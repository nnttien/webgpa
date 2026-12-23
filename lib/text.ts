import type { Term } from "./types";

/** Bỏ dấu, viết thường, gộp khoảng trắng: để so khớp tên. */
export const plain = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/\s+/g, " ").trim();

/** Hai lần học được coi là cùng một môn khi trùng mã; không có mã thì so tên. */
export const courseKey = (c: { code: string; name: string }) =>
  c.code.trim() ? "m:" + plain(c.code).replace(/ /g, "") : "t:" + plain(c.name);

export const termLabel = (t: Term) =>
  `${t.term === 3 ? "Kỳ hè" : "Kỳ " + t.term}, ${t.year}–${t.year + 1}`;

export const termOrder = (t: Term) => t.year * 10 + t.term;

/** Kỳ hè gộp với kỳ 2 cùng năm học khi tính GPA kỳ. */
export const gpaTermOrder = (t: Term) => t.year * 10 + Math.min(t.term, 2);
export const gpaTermShort = (order: number) =>
  `K${order % 10} ${String(Math.floor(order / 10)).slice(2)}–${String(Math.floor(order / 10) + 1).slice(2)}`;

export const fmt = (n: number | null | undefined, digits: number) =>
  n === null || n === undefined ? "–" : n.toFixed(digits).replace(".", ",");
export const fmtShort = (n: number) => String(n).replace(".", ",");

/** Đọc số kiểu Việt ("8,5") hoặc kiểu Anh ("8.5"). null = trống, undefined = không hợp lệ. */
export function readNumber(t: string): number | null | undefined {
  const s = t.trim().replace(",", ".");
  if (!s) return null;
  return /^\d+(\.\d*)?$/.test(s) ? Number(s) : undefined;
}
