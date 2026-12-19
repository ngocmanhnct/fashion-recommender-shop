/** Giờ Việt Nam: UTC+7 cố định, không có giờ mùa hè. */
export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/**
 * Định dạng như LocalDateTime của bản Spring (giờ Việt Nam, không kèm múi giờ), vd
 * "2026-12-19T14:05:09". Frontend hiện nguyên giá trị này.
 */
export function toLocalDateTime(date: Date | null | undefined): string | null {
  if (!date) return null;
  const d = new Date(date.getTime() + VN_OFFSET_MS);
  return (
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
  );
}

/** Ngày (YYYY-MM-DD) theo giờ Việt Nam. */
export function toLocalDate(date: Date | null | undefined): string | null {
  return toLocalDateTime(date)?.slice(0, 10) ?? null;
}

/** Đầu ngày (00:00 giờ Việt Nam) của ngày "YYYY-MM-DD", dạng Date UTC. */
export function startOfVnDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) - VN_OFFSET_MS);
}

/** Đọc LocalDateTime "YYYY-MM-DDTHH:mm[:ss]" theo giờ Việt Nam. */
export function parseVnDateTime(text: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(text);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, s || 0) - VN_OFFSET_MS);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Ngày hôm nay theo giờ Việt Nam (YYYY-MM-DD). */
export function vnToday(nowDate: Date): string {
  return toLocalDate(nowDate)!;
}

/** Cộng số ngày vào "YYYY-MM-DD". */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}
