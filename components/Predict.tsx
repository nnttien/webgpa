"use client";
import { useState } from "react";
import { newId } from "@/lib/data";
import { attempts, cumulative, forecast, gpaOf, predictedState } from "@/lib/gpa";
import { letterRange, rankOf, rowOf } from "@/lib/grade";
import { useStore } from "@/lib/store";
import { courseKey, fmt, gpaTermOrder, termLabel, termOrder } from "@/lib/text";
import type { PredictedCourse, Scenario, Term } from "@/lib/types";
import { Check, currentTerm, Field, Note, NumberInput, TermPicker } from "./ui";

export const sortedScenarios = (s: Scenario[]) => [...s].sort((a, b) => a.pos - b.pos);

export default function Predict() {
  const { data, update } = useStore();
  const scenarios = sortedScenarios(data.scenarios);
  const [selected, setSelected] = useState(scenarios[0]?.id);
  const [open, setOpen] = useState<string | null>(null);
  const sc = scenarios.find((s) => s.id === selected) ?? scenarios[0];
  const nextPos = Math.max(0, ...scenarios.map((s) => s.pos)) + 1;

  const addScenario = () => {
    const id = newId();
    update((d) => ({ ...d, scenarios: [...d.scenarios, { id, name: "Kịch bản mới", assumed: null, pos: nextPos }] }));
    setSelected(id);
  };
  if (!sc) return <button className="btn-main" onClick={addScenario}>Tạo kịch bản</button>;

  const mine = data.predicted.filter((p) => p.scenarioId === sc.id).sort((a, b) => termOrder(a) - termOrder(b) || a.pos - b.pos);
  const f = forecast(data, sc);
  const setSc = (patch: Partial<Scenario>) => update((d) => ({ ...d, scenarios: d.scenarios.map((s) => (s.id === sc.id ? { ...s, ...patch } : s)) }));
  const duplicate = () => {
    const id = newId();
    update((d) => ({
      ...d,
      scenarios: [...d.scenarios, { ...sc, id, name: `${sc.name} (bản sao)`, pos: nextPos }],
      predicted: [...d.predicted, ...mine.map((p) => ({ ...p, id: newId(), scenarioId: id }))],
    }));
    setSelected(id);
  };
  const remove = () => {
    if (!confirm(`Xóa kịch bản ${sc.name}${mine.length ? ` cùng ${mine.length} môn dự đoán` : ""}? Không hoàn tác được.`)) return;
    update((d) => ({ ...d, scenarios: d.scenarios.filter((s) => s.id !== sc.id), predicted: d.predicted.filter((p) => p.scenarioId !== sc.id) }));
  };
  const add = () => {
    const last = mine.at(-1);
    const latest = [...data.semesters].sort((a, b) => termOrder(b) - termOrder(a))[0];
    const t: Term = last ?? latest ?? currentTerm();
    const id = newId();
    update((d) => ({
      ...d,
      predicted: [...d.predicted, { id, scenarioId: sc.id, code: "", name: "", credits: 3, year: t.year, term: t.term,
        letter: (rowOf("B", d.settings) ?? d.settings.scale[0]).letter, improve: false, pos: Math.max(0, ...d.predicted.map((p) => p.pos)) + 1 }],
    }));
    setOpen(id);
  };
  const groups = [...new Set(mine.map(termOrder))];

  return (
    <>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1" role="group" aria-label="Kịch bản">
        {scenarios.map((s) => (
          <button key={s.id} aria-pressed={s.id === sc.id} onClick={() => { setSelected(s.id); setOpen(null); }}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-[15px] ${s.id === sc.id ? "border-accent bg-accent font-semibold text-on-accent" : "border-line bg-card"}`}>{s.name || "Chưa đặt tên"}</button>
        ))}
        <button className="min-h-11 shrink-0 px-3 font-medium text-accent" onClick={addScenario}>+ Kịch bản</button>
      </div>

      <section className="card p-4">
        <p className="text-sm text-muted">GPA cuối khóa dự đoán</p>
        <p className="text-4xl font-semibold">{fmt(f.gpa, 2)}{f.gpa !== null && <span className="ml-3 text-base font-medium">{rankOf(f.gpa)}</span>}</p>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Gồm {f.known.credits} tín chỉ đã đạt hoặc dự đoán{f.remaining > 0 && (f.assumed === null
            ? `. Còn ${f.remaining} tín chỉ chưa tính vì chưa có mức giả định.`
            : `, và ${f.remaining} tín chỉ còn lại giả định ở mức ${fmt(f.assumed, 2)}.`)}
          {f.known.credits > data.settings.programCredits && `. Đã vượt ${data.settings.programCredits} tín chỉ của chương trình, hãy kiểm tra lại các môn.`}
        </p>
        <div className="mt-3">
          <Field label="GPA giả định cho tín chỉ còn lại">
            <NumberInput key={sc.id} label="GPA giả định cho tín chỉ còn lại" nullable max={4} value={sc.assumed}
              placeholder={`Để trống: GPA tích lũy hiện tại (${fmt(gpaOf(cumulative(data)), 2)})`} onChange={(assumed) => setSc({ assumed })} />
          </Field>
        </div>
      </section>

      {mine.length === 0 && <Note>Thêm các môn sắp học và chọn điểm chữ bạn nghĩ sẽ đạt. Dự đoán không ảnh hưởng tới bảng điểm thật.</Note>}
      {groups.map((g) => {
        const rows = mine.filter((p) => termOrder(p) === g);
        const t = f.terms.get(gpaTermOrder(rows[0]));
        return (
          <section key={g}>
            <div className="mb-2 flex items-end justify-between gap-3">
              <h2 className="text-lg font-semibold">{termLabel(rows[0])}</h2>
              <p className="shrink-0 text-sm text-muted">GPA dự đoán <strong className="text-base text-ink">{fmt(t ? gpaOf(t) : null, 2)}</strong></p>
            </div>
            <div className="card divide-y divide-line overflow-hidden">
              {rows.map((p) => <Row key={p.id} p={p} open={open === p.id} toggle={() => setOpen(open === p.id ? null : p.id)} />)}
            </div>
          </section>
        );
      })}
      <button className="btn-main w-full" onClick={add}>Thêm môn dự đoán</button>

      <section className="card space-y-3 p-4">
        <Field label="Tên kịch bản"><input className="field" value={sc.name} onChange={(e) => setSc({ name: e.target.value })} /></Field>
        <div className="flex gap-3">
          <button className="btn" onClick={duplicate}>Nhân bản</button>
          <button className="btn text-bad" onClick={remove}>Xóa kịch bản</button>
        </div>
      </section>
    </>
  );
}

function Row({ p, open, toggle }: { p: PredictedCourse; open: boolean; toggle: () => void }) {
  const { data, update } = useStore();
  const s = data.settings;
  const st = predictedState(p, data, attempts(data));
  const [lo, hi] = letterRange(p.letter, s);
  const counted = st.kind === "new" || st.kind === "improve";
  const hasKey = !!(p.code.trim() || p.name.trim());
  const inReal = hasKey && data.courses.some((c) => courseKey(c) === courseKey(p) && data.semesters.some((x) => x.id === c.semesterId && termOrder(x) === termOrder(p)));
  const set = (patch: Partial<PredictedCourse>) => update((d) => ({ ...d, predicted: d.predicted.map((x) => (x.id === p.id ? { ...x, ...patch } : x)) }));
  const toReal = () => update((d) => {
    let sem = d.semesters.find((x) => termOrder(x) === termOrder(p));
    const semesters = sem ? d.semesters : [...d.semesters, (sem = { id: newId(), year: p.year, term: p.term })];
    return {
      ...d, semesters,
      courses: [...d.courses, { id: newId(), semesterId: sem.id, code: p.code, name: p.name, credits: p.credits, noGpa: false,
        scores: { cc: null, kt1: null, kt2: null, ck: null }, pos: Math.max(0, ...d.courses.map((c) => c.pos)) + 1 }],
    };
  });
  return (
    <div>
      <div className="flex items-center gap-2 pr-3">
        <button className="flex min-h-16 min-w-0 grow flex-col justify-center px-4 py-2.5 text-left" onClick={toggle} aria-expanded={open}>
          <span className="font-medium leading-snug">{p.name || "Môn chưa đặt tên"}</span>
          <span className="text-sm text-muted">{[p.code, `${p.credits} TC`, st.kind === "improve" ? "cải thiện" : !counted && "không tính, đã có điểm thật"].filter(Boolean).join(" · ")}</span>
        </button>
        <div className="w-24 shrink-0 py-2 text-center">
          <select className="field font-semibold" aria-label={`Điểm chữ dự kiến của ${p.name || "môn"}`} value={p.letter} onChange={(e) => set({ letter: e.target.value })}>
            {s.scale.map((r) => <option key={r.letter}>{r.letter}</option>)}
          </select>
          <p className="mt-1 text-xs leading-tight text-muted">{fmt(lo, 1)}–{fmt(hi, 1)}<br />hệ 4: {fmt(rowOf(p.letter, s)?.grade4, 1)}</p>
        </div>
      </div>
      {open && (
        <div className="space-y-3 border-t border-line bg-page/60 p-4">
          <Field label="Tên môn"><input className="field" value={p.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Mã môn"><input className="field" autoCapitalize="characters" autoCorrect="off" value={p.code} onChange={(e) => set({ code: e.target.value })} /></Field>
            <Field label="Số tín chỉ"><NumberInput label="Số tín chỉ" integer min={1} max={30} value={p.credits} onChange={(v) => set({ credits: v! })} /></Field>
          </div>
          <TermPicker value={p} onChange={(t) => set({ year: t.year, term: t.term })} />
          {"real" in st && (
            <Note tone={counted ? "soft" : "warn"}>
              Bảng thật: {st.real.grade.letter} ở {termLabel(st.real.semester)}.
              {st.kind === "improve" && " Lấy mức cao hơn giữa điểm thật và dự đoán."}
              {st.kind === "passed" && !st.canImprove && " Môn này không tính vào dự đoán."}
              {st.kind === "graded" && " Kỳ này đã có điểm thật nên dự đoán không được tính."}
            </Note>
          )}
          {(st.kind === "improve" || (st.kind === "passed" && st.canImprove)) && <Check checked={p.improve} onChange={(improve) => set({ improve })}>Học cải thiện môn này</Check>}
          <div className="flex flex-wrap gap-3">
            <button className="btn" disabled={inReal || !hasKey} onClick={toReal}>{inReal ? "Đã có ở bảng thật" : "Chuyển sang bảng thật"}</button>
            <button className="btn text-bad" onClick={() => {
              if (confirm(`Xóa môn dự đoán ${p.name || "chưa đặt tên"}?`)) update((d) => ({ ...d, predicted: d.predicted.filter((x) => x.id !== p.id) }));
            }}>Xóa</button>
          </div>
        </div>
      )}
    </div>
  );
}
