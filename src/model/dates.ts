/** Dates are "YYYY-MM-DD" strings. Arithmetic is done in UTC so daylight saving never shifts a day. */
const DAY = 86400000;
const toMs = (d: string) => Date.parse(d + "T00:00:00Z");
export const addDays = (d: string, n: number) => new Date(toMs(d) + n * DAY).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((toMs(a) - toMs(b)) / DAY);
/** Monday is 0. */
export const weekday = (d: string) => (new Date(toMs(d)).getUTCDay() + 6) % 7;
export const weekStart = (d: string) => addDays(d, -weekday(d));
export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toMs(s));
export const localDate = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
export const range = (end: string, n: number) => Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));
export const show = (d: string, o: Intl.DateTimeFormatOptions, locale = "en-GB") => new Date(toMs(d)).toLocaleDateString(locale, { timeZone: "UTC", ...o });
