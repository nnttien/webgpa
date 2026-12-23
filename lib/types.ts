/** Điểm thành phần: số 0–10, "V" = vắng không lý do, null = chưa có. */
export type Score = number | "V" | null;
export const COMPONENTS = ["cc", "kt1", "kt2", "ck"] as const;
export type Component = (typeof COMPONENTS)[number];
export type Scores = Record<Component, Score>;

/** 1 = kỳ 1, 2 = kỳ 2, 3 = kỳ hè. year = năm bắt đầu của năm học. */
export type TermNo = 1 | 2 | 3;
export interface Term {
  year: number;
  term: TermNo;
}

export interface Semester extends Term {
  id: string;
}
export interface Course {
  id: string;
  semesterId: string;
  code: string;
  name: string;
  credits: number;
  scores: Scores;
  noGpa: boolean;
  pos: number;
}
export interface Scenario {
  id: string;
  name: string;
  /** Mức trung bình giả định cho tín chỉ chưa nhập; null = GPA tích lũy hiện tại. */
  assumed: number | null;
  pos: number;
}
export interface PredictedCourse extends Term {
  id: string;
  scenarioId: string;
  code: string;
  name: string;
  credits: number;
  letter: string;
  /** Học cải thiện môn đã đạt ở bảng thật. */
  improve: boolean;
  pos: number;
}
export interface ScaleRow {
  letter: string;
  min: number;
  grade4: number;
}
export interface Settings {
  weights: Record<Component, number>;
  scale: ScaleRow[];
  programCredits: number;
  targetGpa: number;
}
export interface Data {
  semesters: Semester[];
  courses: Course[];
  scenarios: Scenario[];
  predicted: PredictedCourse[];
  settings: Settings;
}
