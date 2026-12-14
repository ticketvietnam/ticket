import {
  issueResponse,
  bookResponse,
  cancelResponse,
  retrieveResponse,
  searchResponse,
  selectResponse,
  signInResponse,
  type BookRequest,
  type BookResponse,
  type RetrieveResponse,
  type SearchInput,
  type SearchResponse,
  type SelectResponse,
} from "./types";

export class TripotaError extends Error {
  constructor(
    message: string,
    readonly code: string | null,
    readonly httpStatus: number | null,
  ) {
    super(message);
    this.name = "TripotaError";
  }
}

export type CallLog = {
  command: string;
  ok: boolean;
  durationMs: number;
  error?: string;
  bookingCode?: string;
};

export type TripotaConfig = {
  baseUrl: string;
  partnerCode: string;
  userName: string;
  password: string;
  /** Ghi nhật ký mỗi lệnh gọi (không bao giờ nhận token hay mật khẩu). */
  log?: (entry: CallLog) => Promise<void> | void;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

const MAX_DAYS_AHEAD = 365;

/**
 * Client Tripota Flight Hub. Chỉ chạy được từ IP đã whitelist (server thật).
 * Quy tắc cứng: không có hàm nào gọi book với autoIssue=true.
 */
export class TripotaClient {
  private token: { value: string; expiresAt: number } | null = null;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly config: TripotaConfig) {
    this.fetchFn = config.fetch ?? fetch;
  }

  /** Tìm chuyến trên một hệ (VJ, 1A, ...). Trả nguyên phản hồi đã kiểm tra kiểu. */
  async search(system: string, input: SearchInput): Promise<SearchResponse> {
    assertDateWindow(input.departDate);
    if (input.returnDate) assertDateWindow(input.returnDate);

    const flights = [
      { leg: 1, startPoint: input.from, endPoint: input.to, departDate: input.departDate, preferCabin: "Y" },
    ];
    if (input.returnDate) {
      flights.push({ leg: 2, startPoint: input.to, endPoint: input.from, departDate: input.returnDate, preferCabin: "Y" });
    }

    const raw = await this.call("search", "/api/v1/flight/search", {
      system,
      adt: input.adt,
      chd: input.chd,
      inf: input.inf,
      flights,
    });
    const parsed = searchResponse.parse(raw);
    const failed = parsed.find((b) => b.status === false);
    if (failed && !parsed.some((b) => (b.fareDatas?.length ?? 0) > 0)) {
      throw new TripotaError(failed.error?.message ?? "Tripota trả status=false", failed.error?.id ?? null, 200);
    }
    return parsed;
  }

  /** Kiểm tra lại giá của lựa chọn trước khi giữ chỗ. */
  async select(system: string, flightValues: string[], validatingCarrier?: string | null): Promise<SelectResponse> {
    const raw = await this.call("select", "/api/v1/flight/select", {
      system,
      flightValues,
      ...(validatingCarrier ? { validatingCarrier } : {}),
    });
    return ensureOk(selectResponse.parse(raw));
  }

  /**
   * Giữ chỗ. autoIssue luôn là false: hàm này KHÔNG BAO GIỜ xuất vé.
   * Xuất vé (trừ tiền) chỉ đi qua issueticket, sau khi thanh toán đã xác nhận.
   */
  async hold(req: BookRequest): Promise<BookResponse> {
    const body = { ...req, autoIssue: false as const };
    const raw = await this.call("book", "/api/v1/flight/book", body);
    const parsed = ensureOk(bookResponse.parse(raw));
    if (!parsed.bookingCode) throw new TripotaError("Tripota không trả mã đặt chỗ", null, 200);
    return parsed;
  }

  async retrieve(system: string, bookingCode: string): Promise<RetrieveResponse> {
    const raw = await this.call(
      "retrieve",
      "/api/v1/flight/retrieve",
      { system, bookingCode, showFaceBooking: false, hiddenFare: false },
      false,
      bookingCode,
    );
    return ensureOk(retrieveResponse.parse(raw));
  }

  /**
   * Xuất vé: TRỪ TIỀN THẬT trên tài khoản đại lý. Chỉ gọi từ issueOrder() sau khi
   * thanh toán đã xác nhận, công tắc tripota.issue đang bật và trong hạn mức.
   * Không tự thử lại khi lỗi mạng: kết quả không rõ phải đối soát bằng retrieve.
   */
  async issueTicket(system: string, bookingCode: string) {
    const raw = await this.call("issueticket", "/api/v1/flight/issueticket", { system, bookingCode }, false, bookingCode);
    return ensureOk(issueResponse.parse(raw));
  }

  /** Hủy chỗ đang giữ (chưa xuất vé). */
  async cancelBooking(system: string, bookingCode: string): Promise<void> {
    const raw = await this.call("cancelbooking", "/api/v1/flight/cancelbooking", { system, bookingCode }, false, bookingCode);
    ensureOk(cancelResponse.parse(raw));
  }

  private async call(
    command: string,
    path: string,
    body: unknown,
    retried = false,
    bookingCode?: string,
  ): Promise<unknown> {
    const started = Date.now();
    try {
      const token = await this.getToken();
      const res = await this.request(path, body, token);
      if (res.status === 401 && !retried) {
        this.token = null;
        return this.call(command, path, body, true, bookingCode);
      }
      const data = await readJson(res);
      if (!res.ok) throw errorFrom4xx(res.status, data);
      const code = bookingCode ?? (data as { bookingCode?: string } | null)?.bookingCode ?? undefined;
      const failed = (data as { status?: boolean } | null)?.status === false;
      await this.config.log?.({
        command,
        ok: !failed,
        durationMs: Date.now() - started,
        bookingCode: code,
        ...(failed ? { error: (data as { error?: { message?: string } }).error?.message ?? "status=false" } : {}),
      });
      return data;
    } catch (err) {
      await this.config.log?.({
        command,
        ok: false,
        durationMs: Date.now() - started,
        bookingCode,
        error: describeError(err),
      });
      throw err;
    }
  }

  private async getToken(): Promise<string> {
    // Làm mới sớm 10 phút trước khi token 24 giờ hết hạn.
    if (this.token && this.token.expiresAt - 10 * 60_000 > Date.now()) return this.token.value;
    const started = Date.now();
    const res = await this.request("/api/v1/sign-in", {
      partnerCode: this.config.partnerCode,
      userName: this.config.userName,
      password: this.config.password,
    });
    const data = await readJson(res);
    if (!res.ok) {
      const err = errorFrom4xx(res.status, data);
      await this.config.log?.({ command: "sign-in", ok: false, durationMs: Date.now() - started, error: err.message });
      throw err;
    }
    const parsed = signInResponse.parse(data);
    const expiresAt = parsed.expiresAt
      ? Date.parse(parsed.expiresAt)
      : Date.now() + (parsed.expiresIn ?? 86_400) * 1000;
    this.token = { value: parsed.accessToken, expiresAt };
    await this.config.log?.({ command: "sign-in", ok: true, durationMs: Date.now() - started });
    return parsed.accessToken;
  }

  private request(path: string, body: unknown, token?: string): Promise<Response> {
    return this.fetchFn(new URL(path, this.config.baseUrl), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.config.timeoutMs ?? 35_000),
    });
  }
}

/** Ngày bay phải từ hôm nay tới hôm nay + 365 ngày (theo giờ Việt Nam). */
export function assertDateWindow(date: string, now = new Date()): void {
  const today = new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
  const max = new Date(Date.parse(today) + MAX_DAYS_AHEAD * 86_400_000).toISOString().slice(0, 10);
  if (date < today) throw new TripotaError("Ngày bay đã qua", "DATE_PAST", null);
  if (date > max) throw new TripotaError("Chỉ tìm được chuyến trong vòng 365 ngày tới", "DATE_TOO_FAR", null);
}

/** Lỗi dạng HTTP 200 + status=false. */
function ensureOk<T extends { status?: boolean | null; error?: { id?: string | null; message?: string | null } | null }>(
  r: T,
): T {
  if (r.status === false) {
    throw new TripotaError(r.error?.message ?? "Tripota trả status=false", r.error?.id ?? null, 200);
  }
  return r;
}

/**
 * Đọc thời gian Tripota trả về: "ddMMyyyy HHmm" (theo swagger) hoặc ISO không múi giờ (theo đo thực tế).
 * Coi là giờ Việt Nam (+07:00). Trả null nếu không đọc được.
 */
export function parseTripotaTime(value: string | null | undefined): Date | null {
  if (!value) return null;
  let m = /^(\d{2})(\d{2})(\d{4}) (\d{2})(\d{2})$/.exec(value.trim());
  if (m) return new Date(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:00+07:00`);
  m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?)(Z|[+-]\d{2}:\d{2})?$/.exec(value.trim());
  if (m) {
    const d = new Date(m[3] ? value : `${m[1]}${m[2] ? "" : ":00"}+07:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** Thông điệp lỗi kèm mã nguyên nhân mạng (ECONNRESET, ENOTFOUND, ...), không chứa token. */
export function describeError(err: unknown): string {
  if (!(err instanceof Error)) return String(err).slice(0, 500);
  const cause = (err as { cause?: { code?: string; message?: string } }).cause;
  const detail = cause?.code ?? cause?.message;
  return (detail ? `${err.message} (${detail})` : err.message).slice(0, 500);
}

async function readJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new TripotaError(`Phản hồi không phải JSON (HTTP ${res.status})`, null, res.status);
  }
}

function errorFrom4xx(status: number, data: unknown): TripotaError {
  const first = (data as { errors?: { errorCode?: { id?: string; message?: string }; description?: string }[] })
    ?.errors?.[0];
  const message = first?.errorCode?.message ?? first?.description ?? `Tripota trả HTTP ${status}`;
  return new TripotaError(message, first?.errorCode?.id ?? null, status);
}
