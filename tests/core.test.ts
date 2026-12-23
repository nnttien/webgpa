import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS as S } from "@/lib/config";
import { applyChanges, diff, emptyData, isEmpty, mergeLocal, readData } from "@/lib/data";
import { finalNeeded, gradeCourse, letterFor, rankOf } from "@/lib/grade";
import { cumulative, forecast, gpaOf, relearn, targetNeeded, termTallies } from "@/lib/gpa";
import { applyImport, parseCourses, parseTerm, planImport, TEMPLATE } from "@/lib/import";
import type { Data, PredictedCourse, Score, TermNo } from "@/lib/types";

const sc = (cc: Score, kt1: Score, kt2: Score, ck: Score) => ({ cc, kt1, kt2, ck });
const all = (v: Score) => sc(v, v, v, v);
const grade = (s: ReturnType<typeof sc>, noGpa = false) => gradeCourse({ scores: s, noGpa }, S);
const id = () => crypto.randomUUID();
type C = [code: string, credits: number, score: Score, year: number, term: TermNo, noGpa?: boolean];
function make(...cs: C[]): Data {
  const d = emptyData();
  cs.forEach(([code, credits, v, year, term, noGpa = false], pos) => {
    let sem = d.semesters.find((s) => s.year === year && s.term === term);
    if (!sem) d.semesters.push((sem = { id: id(), year, term }));
    d.courses.push({ id: id(), semesterId: sem.id, code, name: code, credits, scores: all(v), noGpa, pos });
  });
  return d;
}
const predict = (d: Data, code: string, credits: number, letter: string, year: number, term: TermNo, improve = false) =>
  d.predicted.push({ id: id(), scenarioId: d.scenarios[0].id, code, name: code, credits, letter, year, term, improve, pos: 0 } as PredictedCourse);

describe("mục 9: kiểm thử bắt buộc", () => {
  it("điểm học phần", () => {
    expect(grade(sc(10, 8, 8, 8.5))).toMatchObject({ total: 8.5, letter: "A", grade4: 4 });
    expect(grade(sc(9, 7, 6, 8))).toMatchObject({ total: 7.7, letter: "B", grade4: 3 });
    expect(letterFor(9.4, S)).toMatchObject({ letter: "A", grade4: 4 });
    expect(letterFor(9.5, S)).toMatchObject({ letter: "A+", grade4: 4 });
  });
  it("GPA hai môn", () => expect(gpaOf(cumulative(make(["A", 3, 9, 2025, 1], ["B", 2, 7, 2025, 1])))).toBe(3.6));
  it("cuối kỳ cần", () => expect(finalNeeded(sc(10, 8, 8, null), "A", S)).toEqual({ kind: "ok", score: 8.5 }));
  it("GPA mục tiêu", () =>
    expect(targetNeeded({ points: 350 * 60, credits: 60 }, 3.6, 124)).toEqual({ kind: "need", gpa: 3.69, remaining: 64 }));
});

describe("điểm học phần", () => {
  it("biên của mọi mức", () => {
    for (const [v, l] of [[10, "A+"], [8.4, "B+"], [8, "B+"], [7.9, "B"], [6.9, "C+"], [6.4, "C"], [5.4, "D+"], [4.9, "D"], [3.9, "F"], [0, "F"]] as const)
      expect(letterFor(v, S).letter).toBe(l);
  });
  it("thiếu điểm, vắng, P", () => {
    expect(grade(sc(10, 8, null, 9))).toBeNull();
    expect(grade(sc("V", 8, 8, 8))).toMatchObject({ total: 7.2 });
    expect(grade(sc(10, 10, 10, "V"))).toMatchObject({ total: 4, letter: "F", passed: false });
    expect(grade(all(5), true)).toMatchObject({ letter: "P" });
    expect(grade(all(4.9), true)).toMatchObject({ letter: "F", passed: false });
  });
  it("cuối kỳ cần: làm tròn lên, quá 10, dưới 0", () => {
    expect(finalNeeded(sc(9, 7, 6, null), "B", S)).toEqual({ kind: "ok", score: 7 });
    expect(finalNeeded(sc(9, 7, 6, null), "A", S)).toEqual({ kind: "ok", score: 9.5 });
    expect(finalNeeded(sc(0, 0, 0, null), "A", S)).toEqual({ kind: "impossible" });
    expect(finalNeeded(all(10), "D", S)).toEqual({ kind: "ok", score: 0 });
    expect(finalNeeded(sc(9, null, 6, null), "A", S)).toEqual({ kind: "missing" });
  });
  it("xếp loại", () => expect([3.6, 3.59, 3.19, 2.49, 1.99, 0.99].map(rankOf)).toEqual(["Xuất sắc", "Giỏi", "Khá", "Trung bình", "Yếu", "Kém"]));
});

describe("GPA", () => {
  const d = make(["A", 3, 3, 2025, 1], ["B", 3, 9, 2025, 2], ["A", 3, 7, 2025, 3], ["A", 3, 6, 2026, 1], ["TC", 4, 9, 2025, 1, true]);
  it("tích lũy lấy lần cao nhất, bỏ F và môn không tính", () => expect(cumulative(d)).toEqual({ points: 2100, credits: 6 }));
  it("GPA kỳ kể cả F, hè gộp kỳ 2", () => {
    const t = termTallies(d);
    expect(gpaOf(t.get(20251)!)).toBe(0);
    expect(gpaOf(t.get(20252)!)).toBe(3.5);
    expect(t.has(20253)).toBe(false);
  });
  it("tín chỉ học lại: không tính trượt khi cải thiện", () => {
    expect(relearn(d)).toMatchObject({ credits: 3, level: "none" });
    expect(relearn(make(["A", 3, 7, 2025, 1], ["A", 3, 2, 2025, 2]))).toMatchObject({ credits: 0 });
    expect(relearn(make(["A", 6, 2, 2025, 1]))).toMatchObject({ level: "near" });
    expect(relearn(make(["A", 7, 2, 2025, 1]))).toMatchObject({ level: "over" });
  });
  it("mục tiêu: không đạt được, đã đủ, hết tín chỉ", () => {
    expect(targetNeeded({ points: 200 * 100, credits: 100 }, 3.6, 124).kind).toBe("impossible");
    expect(targetNeeded({ points: 400 * 120, credits: 120 }, 3.6, 124).kind).toBe("enough");
    expect(targetNeeded({ points: 370 * 124, credits: 124 }, 3.6, 124)).toEqual({ kind: "finished", reached: true });
    expect(targetNeeded({ points: 0, credits: 0 }, 3.6, 124)).toMatchObject({ kind: "need", gpa: 3.6 });
  });
});

describe("dự đoán", () => {
  it("gồm điểm thật, dự đoán và phần còn lại", () => {
    const d = make(["A", 60, 7, 2025, 1]);
    predict(d, "X", 24, "A", 2025, 2);
    const f = forecast(d, d.scenarios[0]);
    expect(f).toMatchObject({ remaining: 40, assumed: 3, gpa: 3.19 });
    expect(forecast(d, { ...d.scenarios[0], assumed: 4 }).gpa).toBe(3.52);
  });
  it("môn đã đạt không tính trùng, cải thiện lấy mức cao hơn", () => {
    const d = make(["A", 3, 7, 2025, 1]);
    predict(d, "A", 3, "A", 2026, 1);
    expect(forecast(d, d.scenarios[0]).known).toEqual({ points: 900, credits: 3 });
    d.predicted[0].improve = true;
    expect(forecast(d, d.scenarios[0]).known).toEqual({ points: 1200, credits: 3 });
    d.predicted[0].letter = "C";
    expect(forecast(d, d.scenarios[0]).known).toEqual({ points: 900, credits: 3 });
  });
  it("đã đạt A thì không được cải thiện; F không cộng tín chỉ", () => {
    const d = make(["A", 3, 9, 2025, 1]);
    predict(d, "A", 3, "A+", 2026, 1, true);
    predict(d, "B", 3, "F", 2026, 1);
    const f = forecast(d, d.scenarios[0]);
    expect(f.known.credits).toBe(3);
    expect(gpaOf(f.terms.get(20261)!)).toBe(0);
  });
});

describe("nhập danh sách", () => {
  const T = { year: 2025, term: 1 as TermNo };
  it("đọc kỳ", () => {
    for (const t of ["Kỳ 1, 2025–2026", "HK1 2025-2026", "Học kỳ 1 năm học 2025-2026", "2025-2026 HK1", "20251", "K1 2025/26"]) expect(parseTerm(t), t).toEqual(T);
    expect(parseTerm("Kỳ hè, 2025–2026")).toEqual({ year: 2025, term: 3 });
    expect(parseTerm("2", "2025-2026")).toEqual({ year: 2025, term: 2 });
    for (const t of ["Kỳ 1", "Kỳ 1, 2025–2027", "Toán 1", "Kỳ 4, 2025-2026"]) expect(parseTerm(t), t).toBeNull();
  });
  it("mẫu", () => {
    const r = parseCourses(TEMPLATE, T);
    expect(r.errors).toEqual([]);
    expect(r.rows[0]).toMatchObject({ code: "MON01", credits: 3, scores: sc(10, 8, 8, 8.5) });
    expect(r.rows[2]).toMatchObject({ term: { year: 2025, term: 2 }, scores: {} });
  });
  it("dán từ bảng tính, dòng tiêu đề kỳ, không có dòng cột", () => {
    const r = parseCourses("Kỳ 2, 2025–2026\nM1\tTriết học\t3\t9\t8,5\t7\tV\nM2\tThể chất\t1\t\t\t\t\tx\n", T);
    expect(r.errors).toEqual([]);
    expect(r.rows).toMatchObject([{ term: { term: 2 }, scores: { kt1: 8.5, ck: "V" }, noGpa: null }, { noGpa: true }]);
  });
  it("CSV có ngoặc kép và bảng Markdown", () => {
    expect(parseCourses('Tên môn,Số tín chỉ,CC\n"Toán, cao cấp",3,"8,5"', T).rows[0]).toMatchObject({ name: "Toán, cao cấp", scores: { cc: 8.5 } });
    expect(parseCourses("| Mã | Tên | TC |\n|---|:---|---|\n| M1 | Toán | 3 |", T).rows).toHaveLength(1);
  });
  it("báo lỗi từng dòng", () => {
    const r = parseCourses("Tên môn;TC;CC\nA;x;\nB;3;11\nC;3;9\nC;3;8\n;3;", T);
    expect(r.rows.map((x) => x.name)).toEqual(["C"]);
    expect(r.errors.map((e) => e.line)).toEqual([2, 3, 5, 6]);
    expect(parseCourses("M1,Toán,3,8,5,7,8,5,9,1", T).errors).toHaveLength(1);
  });
  it("cập nhật, chuyển kỳ, học lại; ô trống không xóa điểm", () => {
    const d = make(["M1", 3, 8, 2025, 1], ["M2", 3, null, 2025, 1]);
    const plan = planImport(parseCourses("Kỳ;Mã môn;Tên;TC\nKỳ 1, 2025-2026;M1;Toán;3\nKỳ 2, 2025-2026;M2;Lý;3\nKỳ 2, 2025-2026;M1;Toán;3", T).rows, d);
    expect(plan.map((p) => p.action)).toEqual(["update", "move", "add"]);
    const n = applyImport(plan, d, id);
    expect(n.courses).toHaveLength(3);
    expect(n.semesters).toHaveLength(2);
    expect(n.courses[0]).toMatchObject({ name: "Toán", scores: all(8) });
    expect(n.courses[1].semesterId).toBe(n.semesters[1].id);
  });
});

describe("dữ liệu", () => {
  it("xuất rồi nhập lại giữ nguyên; file hỏng bị từ chối", () => {
    const d = make(["A", 3, 7, 2025, 1], ["B", 2, "V", 2025, 3]);
    expect(readData(JSON.parse(JSON.stringify(d)))).toEqual(d);
    for (const bad of [null, {}, { ...d, courses: [{ ...d.courses[0], credits: "3" }] }]) expect(() => readData(bad)).toThrow();
  });
  it("diff rồi apply ra đúng bản mới, và giữ dòng máy khác thêm", () => {
    const a = make(["A", 3, 7, 2025, 1], ["B", 2, 8, 2025, 1]);
    const b = { ...a, courses: [{ ...a.courses[0], name: "Mới" }] };
    const c = diff(a, b);
    expect(c.upsert.courses).toHaveLength(1);
    expect(c.remove.courses).toEqual([a.courses[1].id]);
    expect(applyChanges(a, c)).toEqual(b);
    expect(isEmpty(diff(a, structuredClone(a)))).toBe(true);
    const other = { ...a, courses: [...a.courses, { ...a.courses[0], id: id() }] };
    expect(applyChanges(other, c).courses).toHaveLength(2);
  });
  it("gộp dữ liệu trình duyệt không tạo kỳ trùng", () => {
    const m = mergeLocal(make(["A", 3, 7, 2025, 1]), make(["B", 3, 7, 2025, 1]));
    expect(m.semesters).toHaveLength(1);
    expect(m.courses.every((c) => c.semesterId === m.semesters[0].id)).toBe(true);
    expect(m.scenarios).toHaveLength(3);
  });
});
