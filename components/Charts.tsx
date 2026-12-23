"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { attempts, bestAttempts, cumulative, forecast, gpaOf, termTallies } from "@/lib/gpa";
import { useStore } from "@/lib/store";
import { fmt, gpaTermShort } from "@/lib/text";
import { sortedScenarios } from "./Predict";
import { Field, Note } from "./ui";

const tick = { fill: "var(--muted)", fontSize: 12 };
const tip = {
  contentStyle: { background: "var(--card)", border: "1px solid var(--line)", borderRadius: 8, color: "var(--ink)" },
  labelStyle: { color: "var(--muted)" },
  itemStyle: { color: "var(--ink)" },
};

export default function Charts() {
  const { data } = useStore();
  const scenarios = sortedScenarios(data.scenarios);
  const [selected, setSelected] = useState("");
  const sc = scenarios.find((s) => s.id === selected) ?? scenarios[0];

  const real = termTallies(data);
  const pred = sc ? forecast(data, sc).terms : new Map();
  const orders = [...new Set([...real.keys(), ...pred.keys()])].sort((a, b) => a - b);
  const points = orders.map((o) => ({
    name: gpaTermShort(o),
    real: real.has(o) ? gpaOf(real.get(o)!) : null,
    pred: pred.has(o) ? gpaOf(pred.get(o)!) : null,
    dash: pred.has(o) ? gpaOf(pred.get(o)!) : null,
  }));
  // Nối nét đứt từ kỳ thật liền trước kỳ dự đoán đầu tiên.
  const first = points.findIndex((p) => p.dash !== null);
  if (first > 0) points[first - 1].dash = points[first - 1].real;

  const count = new Map<string, number>();
  for (const a of bestAttempts(attempts(data)).values()) count.set(a.grade.letter, (count.get(a.grade.letter) ?? 0) + 1);
  const letters = data.settings.scale.map((r) => ({ letter: r.letter, n: count.get(r.letter) ?? 0 }));

  const sum = cumulative(data);
  const total = data.settings.programCredits;
  const pct = Math.min(100, (sum.credits / total) * 100);

  return (
    <>
      <section className="card p-4">
        <h2 className="text-lg font-semibold">Tiến độ tín chỉ</h2>
        {sum.credits === 0 ? <Empty>Khi có môn đạt đủ điểm, tiến độ sẽ hiện ở đây.</Empty> : (
          <>
            <p className="mt-1 text-sm text-muted"><strong className="text-xl text-ink">{sum.credits}</strong> / {total} tín chỉ ({fmt(pct, 1)}%)</p>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-soft" role="progressbar" aria-label="Tín chỉ đã đạt" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(sum.credits, total)}>
              <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
            </div>
          </>
        )}
      </section>

      <section className="card p-4">
        <h2 className="text-lg font-semibold">GPA theo kỳ</h2>
        {scenarios.length > 0 && (
          <Field label="Kịch bản dự đoán" className="mt-2">
            <select className="field" value={sc.id} onChange={(e) => setSelected(e.target.value)}>{scenarios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </Field>
        )}
        {points.length === 0 ? <Empty>Nhập đủ điểm cho ít nhất một môn, hoặc thêm môn dự đoán, để xem đường GPA.</Empty> : (
          <>
            <ul className="mt-3 flex gap-5 text-sm text-muted">
              {[["Thật", undefined], ["Dự đoán", "5 4"]].map(([label, dash]) => (
                <li key={label} className="flex items-center gap-2">
                  <svg width="26" height="8" aria-hidden><path d="M1 4h24" stroke="var(--accent)" strokeWidth="2" strokeDasharray={dash} /></svg>{label}
                </li>
              ))}
            </ul>
            <div className="mt-2 h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points} margin={{ top: 12, right: 24, left: -22, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="name" tick={tick} tickLine={false} axisLine={{ stroke: "var(--line)" }} padding={{ left: 14, right: 14 }} />
                  <YAxis domain={[0, 4]} ticks={[0, 1, 2, 3, 4]} tick={tick} tickLine={false} axisLine={false} />
                  <Tooltip {...tip} content={({ active, label }) => {
                    const p = active ? points.find((x) => x.name === label) : undefined;
                    return p ? (
                      <div style={{ ...tip.contentStyle, padding: "8px 12px", fontSize: 14 }}>
                        <p className="text-muted">{p.name}</p>
                        {p.real !== null && <p><strong>{fmt(p.real, 2)}</strong> thật</p>}
                        {p.pred !== null && <p><strong>{fmt(p.pred, 2)}</strong> dự đoán</p>}
                      </div>
                    ) : null;
                  }} />
                  <Line dataKey="dash" stroke="var(--accent)" strokeWidth={2} strokeDasharray="5 4" connectNulls isAnimationActive={false}
                    dot={{ r: 4, fill: "var(--card)", stroke: "var(--accent)", strokeWidth: 2, strokeDasharray: "0" }} />
                  <Line dataKey="real" stroke="var(--accent)" strokeWidth={2} connectNulls isAnimationActive={false}
                    dot={{ r: 4, fill: "var(--accent)", stroke: "var(--card)", strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <details className="mt-2 text-sm">
              <summary className="min-h-11 content-center text-accent">Xem dạng bảng</summary>
              <table className="w-full text-right">
                <thead className="text-muted"><tr><th className="text-left font-normal">Kỳ</th><th className="font-normal">Thật</th><th className="font-normal">Dự đoán</th></tr></thead>
                <tbody>{points.map((p) => <tr key={p.name} className="border-t border-line"><td className="py-1.5 text-left">{p.name}</td><td>{fmt(p.real, 2)}</td><td>{fmt(p.pred, 2)}</td></tr>)}</tbody>
              </table>
            </details>
            <p className="mt-1 text-sm text-muted">Kỳ hè gộp vào kỳ 2 cùng năm học.</p>
          </>
        )}
      </section>

      <section className="card p-4">
        <h2 className="text-lg font-semibold">Số môn theo điểm chữ</h2>
        {count.size === 0 ? <Empty>Nhập đủ điểm cho ít nhất một môn để xem phân bố.</Empty> : (
          <>
            <p className="text-sm text-muted">Mỗi môn lấy lần điểm cao nhất, không gồm môn không tính GPA.</p>
            <div className="mt-2 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={letters} margin={{ top: 22, right: 0, left: 0, bottom: 0 }}>
                  <XAxis dataKey="letter" interval={0} tick={tick} tickLine={false} axisLine={{ stroke: "var(--line)" }} />
                  <YAxis hide allowDecimals={false} />
                  <Tooltip {...tip} cursor={{ fill: "var(--soft)" }} formatter={(v) => [`${v} môn`, ""]} separator="" />
                  <Bar dataKey="n" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
                    <LabelList dataKey="n" position="top" fill="var(--ink)" fontSize={13} formatter={(v) => (v ? String(v) : "")} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </section>
    </>
  );
}

const Empty = ({ children }: { children: string }) => <div className="mt-3"><Note>{children}</Note></div>;
