import { describe, expect, it } from "vitest";
import { FLAGS, isEnabled, isFlagKey } from "@/lib/flags";

describe("công tắc tính năng", () => {
  it("thiếu bản ghi thì coi là tắt", async () => {
    expect(await isEnabled(FLAGS.tripotaIssue, async () => null)).toBe(false);
  });

  it("đọc đúng trạng thái đã bật", async () => {
    expect(await isEnabled(FLAGS.tripotaBook, async () => ({ enabled: true }))).toBe(true);
  });

  it("nhận diện khóa hợp lệ", () => {
    expect(isFlagKey("tripota.issue")).toBe(true);
    expect(isFlagKey("tripota.autoissue")).toBe(false);
  });
});
