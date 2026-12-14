import { searchResponse, signInResponse, type SearchInput, type SearchResponse } from "./types";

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

  private async call(command: string, path: string, body: unknown, retried = false): Promise<unknown> {
    const started = Date.now();
    try {
      const token = await this.getToken();
      const res = await this.request(path, body, token);
      if (res.status === 401 && !retried) {
        this.token = null;
        return this.call(command, path, body, true);
      }
      const data = await readJson(res);
      if (!res.ok) throw errorFrom4xx(res.status, data);
      await this.config.log?.({ command, ok: true, durationMs: Date.now() - started });
      return data;
    } catch (err) {
      await this.config.log?.({
        command,
        ok: false,
        durationMs: Date.now() - started,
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
