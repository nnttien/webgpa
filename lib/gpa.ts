import { IMPROVE_MAX_LETTER, RELEARN_LIMIT, RELEARN_NEAR } from "./config";
import { gradeCourse, rowOf, type Grade } from "./grade";
import { courseKey, gpaTermOrder, termOrder } from "./text";
import type { Course, Data, PredictedCourse, Scenario, Semester, Settings } from "./types";

/** Tổng cộng dồn bằng số nguyên: points = Σ (hệ 4 × 100) × tín chỉ. */
export interface Tally {
  points: number;
  credits: number;
}
const add = (t: Tally, grade4: number, credits: number) => {
  t.points += Math.round(grade4 * 100) * credits;
  t.credits += credits;
};
export const gpaOf = (t: Tally): number | null =>
  t.credits === 0 ? null : Math.floor((2 * t.points + t.credits) / (2 * t.credits)) / 100;

export interface Attempt {
  course: Course;
  semester: Semester;
  grade: Grade;
}

/** Các lần học đã có điểm và tính GPA, theo thứ tự thời gian. */
export function attempts(d: Data): Attempt[] {
  const sem = new Map(d.semesters.map((s) => [s.id, s]));
  const out: Attempt[] = [];
  for (const course of d.courses) {
    const semester = sem.get(course.semesterId);
    const grade = course.noGpa ? null : gradeCourse(course, d.settings);
    if (semester && grade) out.push({ course, semester, grade });
  }
  return out.sort((a, b) => termOrder(a.semester) - termOrder(b.semester) || a.course.pos - b.course.pos);
}

/** Lần điểm cao nhất của mỗi môn (kể cả môn mới chỉ trượt). */
export function bestAttempts(list: Attempt[]): Map<string, Attempt> {
  const best = new Map<string, Attempt>();
  const rank = (a: Attempt) => (a.grade.passed ? 100 : 0) + (a.grade.total ?? 0);
  for (const a of list) {
    const k = courseKey(a.course);
    const cur = best.get(k);
    if (!cur || rank(a) > rank(cur)) best.set(k, a);
  }
  return best;
}

export function cumulative(d: Data): Tally {
  const t = { points: 0, credits: 0 };
  for (const a of bestAttempts(attempts(d)).values()) if (a.grade.passed) add(t, a.grade.grade4, a.course.credits);
  return t;
}

/** GPA từng kỳ (kể cả F), khóa là gpaTermOrder nên kỳ hè đã gộp vào kỳ 2. */
export function termTallies(d: Data): Map<number, Tally> {
  const out = new Map<number, Tally>();
  for (const a of attempts(d)) {
    const k = gpaTermOrder(a.semester);
    if (!out.has(k)) out.set(k, { points: 0, credits: 0 });
    add(out.get(k)!, a.grade.grade4, a.course.credits);
  }
  return out;
}

export interface Relearn {
  credits: number;
  ratio: number;
  level: "none" | "near" | "over";
}
/** Mỗi lần trượt khi chưa từng đạt môn đó là một lần phải học lại. Trượt lúc học cải thiện không tính. */
export function relearn(d: Data): Relearn {
  const passed = new Set<string>();
  let credits = 0;
  for (const a of attempts(d)) {
    const k = courseKey(a.course);
    if (a.grade.passed) passed.add(k);
    else if (!passed.has(k)) credits += a.course.credits;
  }
  const ratio = credits / d.settings.programCredits;
  const level = ratio > RELEARN_LIMIT ? "over" : ratio >= RELEARN_LIMIT * RELEARN_NEAR ? "near" : "none";
  return { credits, ratio, level };
}

export function canImprove(grade: Grade, s: Settings): boolean {
  const max = rowOf(IMPROVE_MAX_LETTER, s);
  const cur = rowOf(grade.letter, s);
  return grade.passed && !!max && !!cur && cur.min <= max.min;
}

export type PredictedState =
  | { kind: "new" }
  | { kind: "improve"; real: Attempt }
  /** Đã đạt; có thể bật học cải thiện hay không. */
  | { kind: "passed"; real: Attempt; canImprove: boolean }
  /** Bảng thật đã có điểm môn này trong đúng kỳ đó. */
  | { kind: "graded"; real: Attempt };

export function predictedState(p: PredictedCourse, d: Data, list = attempts(d)): PredictedState {
  const key = courseKey(p);
  const same = list.filter((a) => courseKey(a.course) === key);
  const best = bestAttempts(same).get(key);
  if (best?.grade.passed) {
    const ok = canImprove(best.grade, d.settings);
    const inTerm = same.some((a) => termOrder(a.semester) === termOrder(p));
    return p.improve && ok && !inTerm
      ? { kind: "improve", real: best }
      : { kind: "passed", real: best, canImprove: ok && !inTerm };
  }
  const failedHere = same.find((a) => termOrder(a.semester) === termOrder(p));
  return failedHere ? { kind: "graded", real: failedHere } : { kind: "new" };
}

export interface Forecast {
  terms: Map<number, Tally>;
  /** Điểm thật + môn dự đoán, chưa gồm phần giả định. */
  known: Tally;
  remaining: number;
  assumed: number | null;
  gpa: number | null;
}

export function forecast(d: Data, sc: Scenario): Forecast {
  const list = attempts(d);
  const s = d.settings;
  const terms = new Map<number, Tally>();
  const real = termTallies(d);
  const best = new Map<string, { g: number; cr: number }>();
  for (const [k, a] of bestAttempts(list)) if (a.grade.passed) best.set(k, { g: a.grade.grade4, cr: a.course.credits });

  for (const p of d.predicted) {
    if (p.scenarioId !== sc.id) continue;
    const st = predictedState(p, d, list);
    const row = rowOf(p.letter, s);
    if (!row || (st.kind !== "new" && st.kind !== "improve")) continue;
    const tk = gpaTermOrder(p);
    if (!terms.has(tk)) terms.set(tk, { ...(real.get(tk) ?? { points: 0, credits: 0 }) });
    add(terms.get(tk)!, row.grade4, p.credits);
    if (row === s.scale[s.scale.length - 1]) continue;
    const k = courseKey(p);
    const cur = best.get(k);
    if (!cur) best.set(k, { g: row.grade4, cr: p.credits });
    else if (row.grade4 > cur.g) cur.g = row.grade4;
  }

  const known = { points: 0, credits: 0 };
  for (const b of best.values()) add(known, b.g, b.cr);
  const remaining = Math.max(0, s.programCredits - known.credits);
  const assumed = sc.assumed ?? gpaOf(cumulative(d));
  const total = { ...known };
  if (assumed !== null) add(total, assumed, remaining);
  return { terms, known, remaining, assumed, gpa: gpaOf(total) };
}

export type TargetResult =
  | { kind: "need"; gpa: number; remaining: number }
  | { kind: "impossible"; gpa: number; remaining: number }
  | { kind: "enough"; remaining: number }
  | { kind: "finished"; reached: boolean };

export function targetNeeded(t: Tally, target: number, program: number): TargetResult {
  const remaining = program - t.credits;
  if (remaining <= 0) return { kind: "finished", reached: (gpaOf(t) ?? 0) >= target };
  const lack = Math.round(target * 100) * program - t.points;
  if (lack <= 0) return { kind: "enough", remaining };
  const gpa = Math.round(lack / remaining) / 100;
  return { kind: lack > 400 * remaining ? "impossible" : "need", gpa, remaining };
}
