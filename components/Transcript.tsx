"use client";
import { useState } from "react";
import { COMPONENT_LABEL } from "@/lib/config";
import { newId } from "@/lib/data";
import { attempts, bestAttempts, canImprove, gpaOf, relearn, termTallies } from "@/lib/gpa";
import { gradeCourse } from "@/lib/grade";
import { useStore } from "@/lib/store";
import { courseKey, fmt, fmtShort, gpaTermOrder, termLabel, termOrder } from "@/lib/text";
import { COMPONENTS, type Course, type Semester, type Term } from "@/lib/types";
import Import from "./Import";
import { Check, currentTerm, Field, Note, NumberInput, SemesterOptions, sortTerms, TermPicker } from "./ui";

type Sort = "added" | "name" | "score" | "credits";

export default function Transcript() {
  const { data, update } = useStore();
  const [panel, setPanel] = useState<"none" | "term" | "import">("none");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState<Sort>("added");
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null);

  if (panel === "import") return <Import onClose={() => setPanel("none")} />;

  const terms = termTallies(data);
  const re = relearn(data);
  const shown = sortTerms(data.semesters).filter((s) => filter === "all" || !data.semesters.some((x) => x.id === filter) || s.id === filter);
  const order = (a: Course, b: Course) => {
    if (sort === "name") return a.name.localeCompare(b.name, "vi");
    if (sort === "credits") return b.credits - a.credits || a.pos - b.pos;
    if (sort === "score") return (gradeCourse(b, data.settings)?.total ?? -1) - (gradeCourse(a, data.settings)?.total ?? -1) || a.pos - b.pos;
    return a.pos - b.pos;
  };
  const addCourse = (semesterId: string) => {
    const id = newId();
    update((d) => ({
      ...d,
      courses: [...d.courses, { id, semesterId, code: "", name: "", credits: 3, noGpa: false, scores: { cc: null, kt1: null, kt2: null, ck: null }, pos: Math.max(0, ...d.courses.map((c) => c.pos)) + 1 }],
    }));
    setOpen(id);
  };

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <button className="btn-main" aria-expanded={panel === "term"} onClick={() => setPanel(panel === "term" ? "none" : "term")}>Thêm kỳ</button>
        <button className="btn" onClick={() => setPanel("import")}>Nhập danh sách</button>
      </div>
      {panel === "term" && <TermForm onDone={() => { setPanel("none"); setFilter("all"); }} />}

      {re.level !== "none" && (
        <Note tone={re.level === "over" ? "bad" : "warn"}>
          Học lại do trượt: {re.credits} tín chỉ ({fmt(re.ratio * 100, 1)}% chương trình). {re.level === "over"
            ? "Đã vượt 5%, bằng Xuất sắc hoặc Giỏi sẽ bị hạ một mức."
            : "Vượt 5% thì bằng Xuất sắc hoặc Giỏi bị hạ một mức."}
        </Note>
      )}

      {data.semesters.length === 0 ? (
        <div className="card p-5 leading-relaxed">
          <h2 className="font-semibold">Chưa có học kỳ nào</h2>
          <p className="mt-1 text-muted">Bấm “Thêm kỳ” để nhập từng môn, hoặc “Nhập danh sách” để dán cả bảng môn học một lần.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Xem kỳ">
              <select className="field" value={data.semesters.some((s) => s.id === filter) ? filter : "all"} onChange={(e) => setFilter(e.target.value)}>
                <option value="all">Tất cả</option>
                <SemesterOptions semesters={data.semesters} />
              </select>
            </Field>
            <Field label="Sắp xếp môn">
              <select className="field" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="added">Thứ tự nhập</option>
                <option value="name">Tên</option>
                <option value="score">Điểm cao trước</option>
                <option value="credits">Tín chỉ nhiều trước</option>
              </select>
            </Field>
          </div>
          {data.courses.length > 0 && (
            picked ? <BulkBar picked={picked} onClose={() => setPicked(null)} /> : (
              <button className="btn w-full" onClick={() => { setPicked(new Set()); setOpen(null); }}>Chọn nhiều môn để chuyển kỳ</button>
            )
          )}
          {shown.map((s) => (
            <TermSection key={s.id} semester={s} gpa={gpaOf(terms.get(gpaTermOrder(s)) ?? { points: 0, credits: 0 })}
              courses={data.courses.filter((c) => c.semesterId === s.id).sort(order)}
              open={open} setOpen={setOpen} picked={picked} setPicked={setPicked} addCourse={() => addCourse(s.id)} />
          ))}
        </>
      )}
    </>
  );
}

function TermForm({ semester, onDone }: { semester?: Semester; onDone: () => void }) {
  const { data, update } = useStore();
  const [term, setTerm] = useState<Term>(semester ?? currentTerm());
  const taken = data.semesters.some((s) => s.id !== semester?.id && termOrder(s) === termOrder(term));
  const save = () => {
    const t = { year: term.year, term: term.term };
    update((d) => ({
      ...d,
      semesters: semester ? d.semesters.map((s) => (s.id === semester.id ? { ...s, ...t } : s)) : [...d.semesters, { id: newId(), ...t }],
    }));
    onDone();
  };
  return (
    <div className="card space-y-3 p-4">
      <TermPicker value={term} onChange={setTerm} />
      {taken && <p className="text-sm text-bad">{termLabel(term)} đã có rồi.</p>}
      <div className="flex gap-3">
        <button className="btn-main" disabled={taken} onClick={save}>{semester ? "Lưu kỳ" : `Thêm ${termLabel(term)}`}</button>
        {semester && <button className="btn" onClick={onDone}>Thôi</button>}
      </div>
    </div>
  );
}

function BulkBar({ picked, onClose }: { picked: Set<string>; onClose: () => void }) {
  const { data, update } = useStore();
  return (
    <div className="card sticky top-2 z-10 space-y-3 p-4 shadow-md">
      <p className="font-medium">{picked.size ? `Đã chọn ${picked.size} môn` : "Chạm vào các môn cần chuyển"}</p>
      <div className="flex gap-3">
        <select className="field" aria-label="Chuyển các môn đã chọn sang kỳ" value="" disabled={!picked.size}
          onChange={(e) => {
            const semesterId = e.target.value;
            update((d) => ({ ...d, courses: d.courses.map((c) => (picked.has(c.id) ? { ...c, semesterId } : c)) }));
            onClose();
          }}>
          <option value="" disabled>Chuyển sang kỳ…</option>
          <SemesterOptions semesters={data.semesters} />
        </select>
        <button className="btn shrink-0" onClick={onClose}>Xong</button>
      </div>
    </div>
  );
}

function TermSection({ semester, gpa, courses, open, setOpen, picked, setPicked, addCourse }: {
  semester: Semester; gpa: number | null; courses: Course[]; open: string | null; setOpen: (id: string | null) => void;
  picked: Set<string> | null; setPicked: (s: Set<string>) => void; addCourse: () => void;
}) {
  const { data, update } = useStore();
  const [editing, setEditing] = useState(false);
  const merged = semester.term !== 1 && data.semesters.some((s) => s.id !== semester.id && gpaTermOrder(s) === gpaTermOrder(semester));
  const remove = () => {
    if (!confirm(`Xóa ${termLabel(semester)}${courses.length ? ` cùng ${courses.length} môn trong kỳ` : ""}? Không hoàn tác được.`)) return;
    update((d) => ({ ...d, semesters: d.semesters.filter((s) => s.id !== semester.id), courses: d.courses.filter((c) => c.semesterId !== semester.id) }));
  };
  return (
    <section>
      <div className="mb-2 flex items-end justify-between gap-3">
        <h2 className="text-lg font-semibold leading-snug">{termLabel(semester)}</h2>
        <p className="shrink-0 text-right text-sm text-muted">
          {merged ? "GPA kỳ 2 + hè " : "GPA kỳ "}<strong className="text-base text-ink">{fmt(gpa, 2)}</strong>
        </p>
      </div>
      {editing && <div className="mb-3"><TermForm semester={semester} onDone={() => setEditing(false)} /></div>}
      <div className="card divide-y divide-line overflow-hidden">
        {courses.length === 0 && <p className="p-4 text-muted">Kỳ này chưa có môn.</p>}
        {courses.map((c) => (
          <CourseRow key={c.id} course={c} open={open === c.id} toggle={() => setOpen(open === c.id ? null : c.id)}
            picked={picked ? picked.has(c.id) : null}
            pick={() => { const n = new Set(picked); if (!n.delete(c.id)) n.add(c.id); setPicked(n); }} />
        ))}
        {!picked && (
          <div className="flex flex-wrap">
            <button className="min-h-12 grow px-4 text-left font-medium text-accent" onClick={addCourse}>+ Thêm môn</button>
            <button className="min-h-12 px-3 text-sm text-muted" onClick={() => setEditing(!editing)}>Sửa kỳ</button>
            <button className="min-h-12 px-4 text-sm text-bad" onClick={remove}>Xóa kỳ</button>
          </div>
        )}
      </div>
    </section>
  );
}

function CourseRow({ course: c, open, toggle, picked, pick }: { course: Course; open: boolean; toggle: () => void; picked: boolean | null; pick: () => void }) {
  const { data } = useStore();
  const g = gradeCourse(c, data.settings);
  return (
    <div>
      <button className={`flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left ${picked ? "bg-soft" : ""}`}
        onClick={picked === null ? toggle : pick} aria-expanded={picked === null ? open : undefined} aria-pressed={picked ?? undefined}>
        {picked !== null && (
          <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-md border text-sm ${picked ? "border-accent bg-accent text-on-accent" : "border-muted"}`}>{picked ? "✓" : ""}</span>
        )}
        <span className="min-w-0 grow">
          <span className="block font-medium leading-snug">{c.name || "Môn chưa đặt tên"}</span>
          <span className="block text-sm text-muted">{[c.code, `${c.credits} TC`, c.noGpa && "không tính GPA"].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="shrink-0 text-right">
          {g ? (
            <>
              <span className={`block text-lg font-semibold leading-tight ${g.passed ? "" : "text-bad"}`}>{fmt(g.total, 1)} <span className="ml-1">{g.letter}</span></span>
              {!c.noGpa && <span className="block text-sm text-muted">hệ 4: {fmt(g.grade4, 1)}</span>}
            </>
          ) : <span className="text-sm text-muted">chưa đủ điểm</span>}
        </span>
      </button>
      {open && picked === null && <CourseForm course={c} />}
    </div>
  );
}

function CourseForm({ course: c }: { course: Course }) {
  const { data, update } = useStore();
  const set = (patch: Partial<Course>) => update((d) => ({ ...d, courses: d.courses.map((x) => (x.id === c.id ? { ...x, ...patch } : x)) }));

  // Nhắc khi học lại môn đã đạt cao hơn mức được phép cải thiện.
  const here = data.semesters.find((s) => s.id === c.semesterId)!;
  const before = c.noGpa || !(c.code || c.name) ? undefined : bestAttempts(
    attempts(data).filter((a) => a.course.id !== c.id && termOrder(a.semester) < termOrder(here)),
  ).get(courseKey(c));
  const tooHigh = before?.grade.passed && !canImprove(before.grade, data.settings);

  return (
    <div className="space-y-3 border-t border-line bg-page/60 p-4">
      <Field label="Tên môn"><input className="field" value={c.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Mã môn"><input className="field" autoCapitalize="characters" autoCorrect="off" value={c.code} onChange={(e) => set({ code: e.target.value })} /></Field>
        <Field label="Số tín chỉ"><NumberInput label="Số tín chỉ" integer min={1} max={30} value={c.credits} onChange={(v) => set({ credits: v! })} /></Field>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {COMPONENTS.map((k) => {
          const v = c.scores[k];
          const setScore = (s: typeof v) => update((d) => ({ ...d, courses: d.courses.map((x) => (x.id === c.id ? { ...x, scores: { ...x.scores, [k]: s } } : x)) }));
          return (
            <div key={k} className="min-w-0">
              <p className="mb-1 text-sm text-muted">{COMPONENT_LABEL[k]} <span className="text-xs">{data.settings.weights[k]}%</span></p>
              {v === "V" ? <div className="field grid place-items-center text-muted">Vắng</div>
                : <NumberInput label={`Điểm ${COMPONENT_LABEL[k]}`} max={10} nullable value={v} onChange={setScore} />}
              <button className="min-h-11 w-full text-xs text-muted underline" aria-label={`${COMPONENT_LABEL[k]}: ${v === "V" ? "bỏ vắng" : "vắng không lý do"}`}
                onClick={() => setScore(v === "V" ? null : "V")}>{v === "V" ? "Bỏ vắng" : "Vắng"}</button>
            </div>
          );
        })}
      </div>
      {c.scores.ck === "V" && <Note tone="bad">Vắng thi cuối kỳ không lý do: học phần là F.</Note>}
      {tooHigh && <Note tone="warn">Môn này đã đạt {before.grade.letter} ({fmtShort(before.grade.total!)}). Chỉ được học cải thiện khi điểm từ B+ trở xuống.</Note>}
      <Field label="Học kỳ (chọn kỳ khác để chuyển môn)">
        <select className="field" value={c.semesterId} onChange={(e) => set({ semesterId: e.target.value })}><SemesterOptions semesters={data.semesters} /></select>
      </Field>
      <Check checked={c.noGpa} onChange={(noGpa) => set({ noGpa })}>Không tính GPA (môn P, thể chất, quốc phòng)</Check>
      <button className="min-h-11 text-[15px] font-medium text-bad" onClick={() => {
        if (confirm(`Xóa môn ${c.name || "chưa đặt tên"}? Không hoàn tác được.`)) update((d) => ({ ...d, courses: d.courses.filter((x) => x.id !== c.id) }));
      }}>Xóa môn này</button>
    </div>
  );
}
