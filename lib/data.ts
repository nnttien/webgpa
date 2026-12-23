import { DEFAULT_SCENARIOS, DEFAULT_SETTINGS } from "./config";
import { COMPONENTS, type Data, type Score, type Settings, type TermNo } from "./types";

export const newId = () => crypto.randomUUID();

export const emptyData = (): Data => ({
  semesters: [],
  courses: [],
  scenarios: DEFAULT_SCENARIOS.map((name, i) => ({ id: newId(), name, assumed: null, pos: i })),
  predicted: [],
  settings: DEFAULT_SETTINGS,
});

export const hasContent = (d: Data) => d.semesters.length > 0 || d.predicted.length > 0;

/* ---------- Kiểm tra dữ liệu đọc từ ngoài (file sao lưu, trình duyệt, database) ---------- */

type Raw = Record<string, unknown>;
const list = (v: unknown): Raw[] => {
  if (!Array.isArray(v)) throw new Error("Thiếu danh sách dữ liệu");
  return v.map((x) => {
    if (!x || typeof x !== "object") throw new Error("Dòng dữ liệu hỏng");
    return x as Raw;
  });
};
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const id = (v: unknown) => {
  if (typeof v !== "string" || !UUID.test(v)) throw new Error("Mã định danh hỏng");
  return v;
};
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown, min: number, max: number) => {
  if (typeof v !== "number" || !(v >= min && v <= max)) throw new Error("Có số ngoài khoảng cho phép");
  return v;
};
const int = (v: unknown, min: number, max: number) => {
  const n = num(v, min, max);
  if (!Number.isInteger(n)) throw new Error("Có số không nguyên");
  return n;
};
const score = (v: unknown): Score => (v === "V" ? "V" : v === null || v === undefined ? null : num(v, 0, 10));
const pos = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function weightsError(w: Settings["weights"]): string | null {
  const v = COMPONENTS.map((k) => w[k]);
  if (v.some((x) => !Number.isInteger(x) || x < 0 || x > 100)) return "Trọng số phải là số nguyên từ 0 đến 100.";
  return v.reduce((a, b) => a + b, 0) === 100 ? null : "Tổng trọng số phải bằng 100%.";
}
export function scaleError(scale: Settings["scale"]): string | null {
  for (let i = 0; i < scale.length; i++) {
    const r = scale[i];
    if (!(r.min >= 0 && r.min <= 10) || !(r.grade4 >= 0 && r.grade4 <= 4)) return `Dòng ${r.letter} có số ngoài khoảng.`;
    if (i && r.min >= scale[i - 1].min) return `Mức tối thiểu của ${r.letter} phải thấp hơn ${scale[i - 1].letter}.`;
    if (i && r.grade4 > scale[i - 1].grade4) return `Hệ 4 của ${r.letter} không được cao hơn ${scale[i - 1].letter}.`;
  }
  return scale.at(-1)?.min === 0 ? null : "Mức tối thiểu của điểm trượt phải là 0.";
}

function readSettings(v: unknown): Settings {
  if (!v || typeof v !== "object") return DEFAULT_SETTINGS;
  const r = v as Raw;
  const w = (r.weights ?? {}) as Raw;
  const weights = { cc: 0, kt1: 0, kt2: 0, ck: 0 };
  for (const k of COMPONENTS) weights[k] = int(w[k], 0, 100);
  const got = list(r.scale);
  const scale = DEFAULT_SETTINGS.scale.map((d) => {
    const x = got.find((g) => g.letter === d.letter);
    return x ? { letter: d.letter, min: num(x.min, 0, 10), grade4: num(x.grade4, 0, 4) } : d;
  });
  const err = weightsError(weights) ?? scaleError(scale);
  if (err) throw new Error(err);
  return { weights, scale, programCredits: int(r.programCredits, 1, 400), targetGpa: num(r.targetGpa, 0, 4) };
}

/** Ném lỗi nếu dữ liệu hỏng. Dòng mồ côi (kỳ/kịch bản không còn) bị bỏ. */
export function readData(v: unknown): Data {
  if (!v || typeof v !== "object") throw new Error("File không đúng định dạng");
  const r = v as Raw;
  const semesters = list(r.semesters).map((s) => ({
    id: id(s.id), year: int(s.year, 2000, 2100), term: int(s.term, 1, 3) as TermNo,
  }));
  const scenarios = list(r.scenarios).map((s) => ({
    id: id(s.id), name: str(s.name), pos: pos(s.pos),
    assumed: s.assumed === null || s.assumed === undefined ? null : num(s.assumed, 0, 4),
  }));
  const semIds = new Set(semesters.map((s) => s.id));
  const scIds = new Set(scenarios.map((s) => s.id));
  return {
    semesters,
    scenarios,
    courses: list(r.courses).map((c) => {
      const s = (c.scores ?? {}) as Raw;
      return {
        id: id(c.id), semesterId: id(c.semesterId), code: str(c.code), name: str(c.name),
        credits: int(c.credits, 1, 30), noGpa: c.noGpa === true, pos: pos(c.pos),
        scores: { cc: score(s.cc), kt1: score(s.kt1), kt2: score(s.kt2), ck: score(s.ck) },
      };
    }).filter((c) => semIds.has(c.semesterId)),
    predicted: list(r.predicted).map((p) => ({
      id: id(p.id), scenarioId: id(p.scenarioId), code: str(p.code), name: str(p.name),
      credits: int(p.credits, 1, 30), year: int(p.year, 2000, 2100), term: int(p.term, 1, 3) as TermNo,
      letter: str(p.letter), improve: p.improve === true, pos: pos(p.pos),
    })).filter((p) => scIds.has(p.scenarioId)),
    settings: readSettings(r.settings),
  };
}

/* ---------- So sánh thay đổi để chỉ lưu dòng nào đổi ---------- */

export const TABLES = ["semesters", "scenarios", "courses", "predicted"] as const;
export type Table = (typeof TABLES)[number];
type Row = { id: string };
export interface Changes {
  upsert: Record<Table, Row[]>;
  remove: Record<Table, string[]>;
  settings: Settings | null;
}

/** So theo từng trường để không phụ thuộc thứ tự khóa (jsonb của Postgres tự đổi thứ tự). */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => same((a as Raw)[k], (b as Raw)[k]));
}

export function diff(base: Data, next: Data): Changes {
  const c = { upsert: {}, remove: {}, settings: same(base.settings, next.settings) ? null : next.settings } as Changes;
  for (const t of TABLES) {
    const old = new Map((base[t] as Row[]).map((r) => [r.id, r]));
    const now = new Set((next[t] as Row[]).map((r) => r.id));
    c.upsert[t] = (next[t] as Row[]).filter((r) => !same(old.get(r.id), r));
    c.remove[t] = [...old.keys()].filter((k) => !now.has(k));
  }
  return c;
}

export const isEmpty = (c: Changes) =>
  !c.settings && TABLES.every((t) => !c.upsert[t].length && !c.remove[t].length);

export function applyChanges(d: Data, c: Changes): Data {
  const out: Data = { ...d, settings: c.settings ?? d.settings };
  for (const t of TABLES) {
    const up = new Map(c.upsert[t].map((r) => [r.id, r]));
    const gone = new Set(c.remove[t]);
    const kept = (d[t] as Row[]).filter((r) => !gone.has(r.id)).map((r) => {
      const u = up.get(r.id);
      up.delete(r.id);
      return u ?? r;
    });
    (out as unknown as Record<Table, Row[]>)[t] = [...kept, ...up.values()];
  }
  // Kỳ hoặc kịch bản có thể đã bị xóa ở máy khác.
  const sem = new Set(out.semesters.map((s) => s.id));
  const sc = new Set(out.scenarios.map((s) => s.id));
  out.courses = out.courses.filter((x) => sem.has(x.semesterId));
  out.predicted = out.predicted.filter((x) => sc.has(x.scenarioId));
  return out;
}

/** Gộp dữ liệu trên trình duyệt vào tài khoản, không tạo kỳ trùng hay kịch bản rỗng trùng tên. */
export function mergeLocal(remote: Data, local: Data): Data {
  if (!hasContent(remote)) return local;
  const semMap = new Map<string, string>();
  const semesters = [...remote.semesters];
  for (const s of local.semesters) {
    const hit = semesters.find((r) => r.year === s.year && r.term === s.term);
    semMap.set(s.id, hit?.id ?? s.id);
    if (!hit) semesters.push(s);
  }
  const missing = <T extends Row>(a: T[], b: T[]) => {
    const ids = new Set(a.map((x) => x.id));
    return b.filter((x) => !ids.has(x.id));
  };
  const used = new Set(local.predicted.map((p) => p.scenarioId));
  return {
    ...remote,
    semesters,
    courses: [...remote.courses, ...missing(remote.courses, local.courses).map((c) => ({ ...c, semesterId: semMap.get(c.semesterId)! }))],
    scenarios: [...remote.scenarios, ...missing(remote.scenarios, local.scenarios).filter((s) => used.has(s.id))],
    predicted: [...remote.predicted, ...missing(remote.predicted, local.predicted)],
  };
}
