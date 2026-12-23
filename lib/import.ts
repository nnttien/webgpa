import { gradeCourse } from "./grade";
import { courseKey, plain, readNumber, termLabel, termOrder } from "./text";
import { COMPONENTS, type Component, type Course, type Data, type Score, type Term, type TermNo } from "./types";

type Col = "term" | "year" | "code" | "name" | "credits" | Component | "noGpa";

const ALIASES: Record<Col, string[]> = {
  term: ["ky", "hoc ky", "hk", "ky hoc"],
  year: ["nam hoc", "nam"],
  code: ["ma", "ma mon", "ma mon hoc", "ma hoc phan", "ma hp"],
  name: ["ten", "ten mon", "ten mon hoc", "ten hoc phan", "ten hp", "mon", "mon hoc", "hoc phan"],
  credits: ["tc", "tin chi", "so tin chi", "so tc", "stc"],
  cc: ["cc", "chuyen can", "diem cc", "diem chuyen can"],
  kt1: ["kt1", "kt 1", "kiem tra 1", "diem kt1"],
  kt2: ["kt2", "kt 2", "kiem tra 2", "diem kt2"],
  ck: ["ck", "cuoi ky", "thi", "thi cuoi ky", "diem ck", "diem thi"],
  noGpa: ["khong tinh gpa", "khong gpa", "ko tinh gpa"],
};
const NO_HEADER: Col[] = ["code", "name", "credits", "cc", "kt1", "kt2", "ck", "noGpa"];

export const TEMPLATE = `Kỳ;Mã môn;Tên môn;TC;CC;KT1;KT2;CK;Không tính GPA
Kỳ 1, 2025–2026;MON01;Tên môn thứ nhất;3;10;8;8;8,5;
Kỳ 1, 2025–2026;MON02;Tên môn thứ hai;2;9;7;6;;
Kỳ 2, 2025–2026;MON03;Tên môn chưa học;3;;;;;`;

/** Hiểu: "Kỳ 1, 2025–2026", "HK2 2025-2026", "Hè 2025-2026", "20251", hoặc "1" + cột năm học. */
export function parseTerm(text: string, yearText = ""): Term | null {
  const t = plain(`${text} ${yearText}`);
  const compact = /^(20\d\d)([123])$/.exec(t);
  if (compact) return { year: +compact[1], term: +compact[2] as TermNo };
  const y = /(20\d\d)\s*[-–—/]\s*((?:20)?\d\d)(?!\d)/.exec(t);
  if (!y || +y[2] % 100 !== (+y[1] + 1) % 100) return null;
  const rest = t.replace(y[0], " ").trim();
  if (/\bhe\b/.test(rest)) return { year: +y[1], term: 3 };
  const n = /^(?:hoc ky|ky hoc|ky|hk|k)?[\s.:]*([123])[\s,.:()-]*(?:nam hoc|nam)?[\s,.:()-]*$/.exec(rest)
    ?? /^(?:nam hoc|nam)?[\s,.:()-]*(?:hoc ky|ky|hk|k)[\s.:]*([123])$/.exec(rest);
  return n ? { year: +y[1], term: +n[1] as TermNo } : null;
}

function splitCells(text: string): { cells: string[]; line: number }[] {
  const delim = ["\t", ";", "|", ","].find((d) => text.includes(d)) ?? ",";
  const rows: { cells: string[]; line: number }[] = [];
  let cells: string[] = [], cell = "", quoted = false, line = 1, start = 1;
  const endRow = () => {
    cells.push(cell);
    let c = cells.map((x) => x.replace(/\s+/g, " ").trim());
    // Bảng kiểu Markdown: bỏ ô rỗng ở hai đầu.
    if (delim === "|" && c.length > 2 && !c[0] && !c[c.length - 1]) c = c.slice(1, -1);
    if (c.some(Boolean) && !c.every((x) => /^:?-*:?$/.test(x))) rows.push({ cells: c, line: start });
    cells = [];
    cell = "";
    start = line;
  };
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === "\n") line++;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (ch === delim) { cells.push(cell); cell = ""; }
    else if (ch === "\n") endRow();
    else cell += ch;
  }
  endRow();
  return rows;
}

const headerCol = (cell: string): Col | null => {
  const p = plain(cell).replace(/\s*\(.*\)$/, "").replace(/[.:%*]/g, "").trim();
  return (Object.keys(ALIASES) as Col[]).find((k) => ALIASES[k].includes(p)) ?? null;
};

/** undefined = không hợp lệ */
export function parseScore(t: string): Score | undefined {
  if (["v", "vang"].includes(plain(t))) return "V";
  if (/^[-–]$/.test(t.trim())) return null;
  const n = readNumber(t);
  if (typeof n !== "number") return n;
  return n <= 10 ? Math.round(n * 100) / 100 : undefined;
}

export interface ImportRow {
  line: number;
  term: Term;
  code: string;
  name: string;
  credits: number;
  /** Chỉ chứa ô có dữ liệu; ô trống không xóa điểm đã có. */
  scores: Partial<Record<Component, Score>>;
  noGpa: boolean | null;
}
export interface ImportResult {
  rows: ImportRow[];
  errors: { line: number; message: string }[];
}

export function parseCourses(text: string, fallback: Term): ImportResult {
  const res: ImportResult = { rows: [], errors: [] };
  let cols: (Col | null)[] | null = null;
  let current = fallback;
  const seen = new Set<string>();

  for (const { cells, line } of splitCells(text)) {
    const fail = (message: string) => res.errors.push({ line, message });
    const filled = cells.filter(Boolean);
    const head = cells.map(headerCol);
    if (head.includes("name") && head.includes("credits")) { cols = head; continue; }

    // Dòng tiêu đề kỳ đứng một mình: áp dụng cho các môn bên dưới.
    if (filled.length <= 2) {
      const t = parseTerm(filled.join(" "));
      if (t) { current = t; continue; }
    }

    const map: (Col | null)[] = cols ?? (parseTerm(cells[0]) ? ["term", ...NO_HEADER] : NO_HEADER);
    if (cells.slice(map.length).some(Boolean)) {
      fail("Thừa cột. Nếu điểm viết dấu phẩy (8,5) thì ngăn cột bằng dấu chấm phẩy ;");
      continue;
    }
    const get = (k: Col) => { const i = map.indexOf(k); return i < 0 ? "" : cells[i] ?? ""; };

    const name = get("name");
    if (!name) { fail("Thiếu tên môn"); continue; }
    const credits = readNumber(get("credits"));
    if (typeof credits !== "number" || !Number.isInteger(credits) || credits < 1 || credits > 30) {
      fail(`${name}: số tín chỉ phải là số nguyên từ 1 đến 30`);
      continue;
    }
    let term = current;
    if (get("term") || get("year")) {
      const t = parseTerm(get("term"), get("year"));
      if (!t) { fail(`${name}: không hiểu kỳ "${`${get("term")} ${get("year")}`.trim()}", hãy ghi như Kỳ 1, 2025–2026`); continue; }
      term = t;
    }
    const scores: ImportRow["scores"] = {};
    const bad = COMPONENTS.find((k) => {
      const v = parseScore(get(k));
      if (v !== undefined && v !== null) scores[k] = v;
      return v === undefined;
    });
    if (bad) { fail(`${name}: điểm "${get(bad)}" không hợp lệ (0 đến 10, hoặc V)`); continue; }

    const row: ImportRow = {
      line, term, code: get("code"), name, credits, scores,
      noGpa: get("noGpa") ? !["0", "khong", "k", "false", "no", "-"].includes(plain(get("noGpa"))) : null,
    };
    const key = `${termOrder(term)}|${courseKey(row)}`;
    if (seen.has(key)) { fail(`${name}: bị lặp trong ${termLabel(term)}`); continue; }
    seen.add(key);
    res.rows.push(row);
  }
  return res;
}

export interface PlannedRow {
  row: ImportRow;
  action: "add" | "update" | "move";
  existing?: Course;
}

/**
 * Trùng môn trong cùng kỳ: cập nhật. Môn chưa có điểm học phần nằm ở kỳ khác: chuyển kỳ.
 * Môn đã có điểm ở kỳ khác: thêm một lần học mới (học lại / cải thiện).
 */
export function planImport(rows: ImportRow[], d: Data): PlannedRow[] {
  const order = new Map(d.semesters.map((s) => [s.id, termOrder(s)]));
  const used = new Set<string>();
  const plan: PlannedRow[] = rows.map((row) => {
    const existing = d.courses.find(
      (c) => !used.has(c.id) && courseKey(c) === courseKey(row) && order.get(c.semesterId) === termOrder(row.term),
    );
    if (!existing) return { row, action: "add" };
    used.add(existing.id);
    return { row, action: "update", existing };
  });
  for (const p of plan) {
    if (p.action !== "add") continue;
    const existing = d.courses.find(
      (c) => !used.has(c.id) && courseKey(c) === courseKey(p.row) && !gradeCourse(c, d.settings),
    );
    if (!existing) continue;
    used.add(existing.id);
    p.action = "move";
    p.existing = existing;
  }
  return plan;
}

export function applyImport(plan: PlannedRow[], d: Data, newId: () => string): Data {
  const semesters = [...d.semesters];
  const courses = [...d.courses];
  let pos = Math.max(0, ...courses.map((c) => c.pos));
  for (const { row, existing } of plan) {
    let sem = semesters.find((s) => termOrder(s) === termOrder(row.term));
    if (!sem) semesters.push((sem = { id: newId(), ...row.term }));
    const base: Course = existing ?? {
      id: newId(), semesterId: sem.id, code: "", name: "", credits: 0, noGpa: false, pos: ++pos,
      scores: { cc: null, kt1: null, kt2: null, ck: null },
    };
    const next: Course = {
      ...base, semesterId: sem.id, code: row.code || base.code, name: row.name, credits: row.credits,
      noGpa: row.noGpa ?? base.noGpa, scores: { ...base.scores, ...row.scores },
    };
    if (existing) courses[courses.findIndex((c) => c.id === existing.id)] = next;
    else courses.push(next);
  }
  return { ...d, semesters, courses };
}
