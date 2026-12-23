import { PASS_ONLY_MIN, RANKS } from "./config";
import { COMPONENTS, type Course, type ScaleRow, type Scores, type Settings } from "./types";

export interface Grade {
  /** Hệ 10 đã làm tròn; null khi vắng thi cuối kỳ mà còn thiếu điểm khác. */
  total: number | null;
  letter: string;
  grade4: number;
  passed: boolean;
}

export const failRow = (s: Settings): ScaleRow => s.scale[s.scale.length - 1];

export function letterFor(total: number, s: Settings): ScaleRow {
  const t = Math.round(total * 10);
  return s.scale.find((r) => t >= Math.round(r.min * 10)) ?? failRow(s);
}

export const rowOf = (letter: string, s: Settings) => s.scale.find((r) => r.letter === letter);

/** Phần điểm đã nhân trọng số, đơn vị nguyên 1/10000 điểm. V tính là 0. */
const weighted = (v: number | "V", weight: number) => (v === "V" ? 0 : Math.round(v * 100) * weight);

/** Điểm học phần hệ 10, 1 chữ số thập phân; null nếu còn thiếu thành phần. */
export function courseTotal(scores: Scores, s: Settings): number | null {
  let sum = 0;
  for (const k of COMPONENTS) {
    const v = scores[k];
    if (v === null) return null;
    sum += weighted(v, s.weights[k]);
  }
  return Math.floor((sum + 500) / 1000) / 10;
}

export function gradeCourse(c: Pick<Course, "scores" | "noGpa">, s: Settings): Grade | null {
  const total = courseTotal(c.scores, s);
  const fail = failRow(s);
  if (c.scores.ck === "V") return { total, letter: fail.letter, grade4: 0, passed: false };
  if (total === null) return null;
  if (c.noGpa) {
    const passed = total >= PASS_ONLY_MIN;
    return { total, letter: passed ? "P" : fail.letter, grade4: 0, passed };
  }
  const row = letterFor(total, s);
  return { total, letter: row.letter, grade4: row.grade4, passed: row.letter !== fail.letter };
}

export function letterRange(letter: string, s: Settings): [number, number] {
  const i = s.scale.findIndex((r) => r.letter === letter);
  if (i < 0) return [0, 0];
  return [s.scale[i].min, i === 0 ? 10 : Math.round(s.scale[i - 1].min * 10 - 1) / 10];
}

export const rankOf = (gpa: number) => RANKS.find((r) => gpa >= r.min)!.name;

export type FinalNeed = { kind: "ok"; score: number } | { kind: "impossible" } | { kind: "missing" };

/** Điểm cuối kỳ tối thiểu để đạt một điểm chữ, làm tròn LÊN 1 chữ số thập phân. */
export function finalNeeded(scores: Scores, letter: string, s: Settings): FinalNeed {
  let sum = 0;
  for (const k of ["cc", "kt1", "kt2"] as const) {
    const v = scores[k];
    if (v === null) return { kind: "missing" };
    sum += weighted(v, s.weights[k]);
  }
  const min = Math.round((rowOf(letter, s)?.min ?? 0) * 10) * 1000;
  const lack = min - sum;
  if (lack <= 0) return { kind: "ok", score: 0 };
  if (s.weights.ck === 0) return { kind: "impossible" };
  const tenths = Math.ceil(lack / (s.weights.ck * 10));
  return tenths > 100 ? { kind: "impossible" } : { kind: "ok", score: tenths / 10 };
}
