"use client";
import { useState } from "react";
import { cumulative, gpaOf, targetNeeded } from "@/lib/gpa";
import { finalNeeded, letterRange } from "@/lib/grade";
import { useStore } from "@/lib/store";
import { fmt, termLabel, termOrder } from "@/lib/text";
import type { Settings } from "@/lib/types";
import { Field, Note, NumberInput } from "./ui";

export default function Goals() {
  const { data, update } = useStore();
  const s = data.settings;
  const setS = (patch: Partial<Settings>) => update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  const sum = cumulative(data);
  const r = targetNeeded(sum, s.targetGpa, s.programCredits);

  const [courseId, setCourseId] = useState("");
  const [letter, setLetter] = useState("A");
  const sem = new Map(data.semesters.map((x) => [x.id, x]));
  const ready = data.courses.filter((c) => c.scores.ck === null && c.scores.cc !== null && c.scores.kt1 !== null && c.scores.kt2 !== null)
    .sort((a, b) => termOrder(sem.get(b.semesterId)!) - termOrder(sem.get(a.semesterId)!) || a.pos - b.pos);
  const course = ready.find((c) => c.id === courseId) ?? ready[0];
  const goals = s.scale.slice(0, -1);
  const need = course && finalNeeded(course.scores, letter, s);

  return (
    <>
      <section className="card space-y-4 p-4">
        <h2 className="text-lg font-semibold">GPA mục tiêu</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Mục tiêu (hệ 4)"><NumberInput label="GPA mục tiêu" max={4} value={s.targetGpa} onChange={(v) => setS({ targetGpa: v! })} /></Field>
          <Field label="Tổng tín chỉ"><NumberInput label="Tổng tín chỉ chương trình" integer min={1} max={400} value={s.programCredits} onChange={(v) => setS({ programCredits: v! })} /></Field>
        </div>
        <p className="text-sm text-muted">Đã đạt {sum.credits} tín chỉ, GPA {fmt(gpaOf(sum), 2)}.</p>
        <div aria-live="polite">
          {r.kind === "need" && <Big label={`GPA cần cho ${r.remaining} tín chỉ còn lại`} value={fmt(r.gpa, 2)} />}
          {r.kind === "impossible" && <Note tone="bad"><strong>Không còn đạt được.</strong> Phần còn lại phải đạt {fmt(r.gpa, 2)}, cao hơn mức tối đa 4,00.</Note>}
          {r.kind === "enough" && <Note><strong>Đã đủ.</strong> Điểm hiện tại đã đảm bảo mục tiêu {fmt(s.targetGpa, 2)}.</Note>}
          {r.kind === "finished" && <Note tone={r.reached ? "soft" : "bad"}>Đã hết tín chỉ của chương trình: <strong>{r.reached ? "đạt mục tiêu" : "chưa đạt mục tiêu"}</strong>.</Note>}
        </div>
      </section>

      <section className="card space-y-4 p-4">
        <h2 className="text-lg font-semibold">Cuối kỳ cần bao nhiêu</h2>
        {!course ? <p className="leading-relaxed text-muted">Nhập đủ CC, KT1, KT2 của một môn ở Bảng điểm và để trống CK, môn đó sẽ hiện ở đây.</p> : (
          <>
            <Field label="Môn">
              <select className="field" value={course.id} onChange={(e) => setCourseId(e.target.value)}>
                {ready.map((c) => <option key={c.id} value={c.id}>{c.name || "Chưa đặt tên"} ({termLabel(sem.get(c.semesterId)!)})</option>)}
              </select>
            </Field>
            <Field label="Muốn đạt">
              <select className="field" value={letter} onChange={(e) => setLetter(e.target.value)}>
                {goals.map((g) => <option key={g.letter} value={g.letter}>{g.letter} (từ {fmt(letterRange(g.letter, s)[0], 1)})</option>)}
              </select>
            </Field>
            <div aria-live="polite">
              {need!.kind === "ok" ? <Big label="Điểm cuối kỳ cần ít nhất" value={fmt(need!.kind === "ok" ? need!.score : 0, 1)} />
                : <Note tone="bad"><strong>Không đạt được {letter}</strong>, dù cuối kỳ được 10.</Note>}
            </div>
          </>
        )}
      </section>
    </>
  );
}

const Big = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg bg-soft px-4 py-3"><p className="text-sm">{label}</p><p className="text-4xl font-semibold">{value}</p></div>
);
