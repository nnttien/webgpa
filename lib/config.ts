import type { Component, Settings } from "./types";

/** Giá trị mặc định theo Điều 12, Nghị quyết 269/NQ-HĐHV (Học viện Ngân hàng). */
export const DEFAULT_SETTINGS: Settings = {
  weights: { cc: 10, kt1: 15, kt2: 15, ck: 60 },
  // Xếp từ cao xuống thấp; dòng cuối là điểm trượt.
  scale: [
    { letter: "A+", min: 9.5, grade4: 4 },
    { letter: "A", min: 8.5, grade4: 4 },
    { letter: "B+", min: 8, grade4: 3.5 },
    { letter: "B", min: 7, grade4: 3 },
    { letter: "C+", min: 6.5, grade4: 2.5 },
    { letter: "C", min: 5.5, grade4: 2 },
    { letter: "D+", min: 5, grade4: 1.5 },
    { letter: "D", min: 4, grade4: 1 },
    { letter: "F", min: 0, grade4: 0 },
  ],
  programCredits: 124,
  targetGpa: 3.6,
};

export const RANKS = [
  { min: 3.6, name: "Xuất sắc" },
  { min: 3.2, name: "Giỏi" },
  { min: 2.5, name: "Khá" },
  { min: 2, name: "Trung bình" },
  { min: 1, name: "Yếu" },
  { min: 0, name: "Kém" },
];

/** Học phần chỉ yêu cầu đạt: từ mức này là P. */
export const PASS_ONLY_MIN = 5;
/** Chỉ được học cải thiện khi điểm đạt từ mức này trở xuống. */
export const IMPROVE_MAX_LETTER = "B+";
/** Tín chỉ học lại vượt tỉ lệ này thì bằng Xuất sắc/Giỏi bị hạ một mức. */
export const RELEARN_LIMIT = 0.05;
/** Bắt đầu nhắc khi chạm tỉ lệ này của giới hạn (ý "gần 5%"). */
export const RELEARN_NEAR = 0.6;

export const DEFAULT_SCENARIOS = ["An toàn", "Cố gắng", "Tối đa"];

export const COMPONENT_LABEL: Record<Component, string> = {
  cc: "CC",
  kt1: "KT1",
  kt2: "KT2",
  ck: "CK",
};
