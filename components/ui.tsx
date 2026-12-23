"use client";
import { useId, useState, type ReactNode } from "react";
import { readNumber, fmtShort, termLabel, termOrder } from "@/lib/text";
import type { Semester, Term, TermNo } from "@/lib/types";

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-sm text-muted">{label}</span>
      {children}
    </label>
  );
}

/** Ô số nhận cả "8,5" và "8.5". Giá trị sai được giữ trên màn hình, tô đỏ và không lưu. */
export function NumberInput({ value, onChange, min = 0, max, integer = false, nullable = false, label, placeholder }: {
  value: number | null; onChange: (v: number | null) => void; min?: number; max: number;
  integer?: boolean; nullable?: boolean; label: string; placeholder?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const errId = useId();
  const text = draft ?? (value === null ? "" : fmtShort(value));
  const parse = (t: string) => {
    const n = readNumber(t);
    if (n === undefined || (n === null && !nullable)) return undefined;
    if (n !== null && (n < min || n > max || (integer && !Number.isInteger(n)))) return undefined;
    return n === null ? null : Math.round(n * 100) / 100;
  };
  const bad = parse(text) === undefined;
  return (
    <>
      <input
        className="field" type="text" inputMode={integer ? "numeric" : "decimal"} autoComplete="off"
        aria-label={label} aria-invalid={bad} aria-describedby={bad ? errId : undefined} placeholder={placeholder} value={text}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = parse(e.target.value);
          if (n !== undefined && n !== value) onChange(n);
        }}
        onBlur={() => { if (!bad) setDraft(null); }}
      />
      {bad && <span id={errId} className="mt-1 block text-xs text-bad">{integer ? "Số nguyên" : "Số"} từ {fmtShort(min)} đến {fmtShort(max)}</span>}
    </>
  );
}

const THIS_YEAR = new Date().getFullYear();
/** Năm học hiện tại bắt đầu từ tháng 8. */
export const currentTerm = (): Term => {
  const m = new Date().getMonth() + 1;
  return m >= 8 ? { year: THIS_YEAR, term: 1 } : { year: THIS_YEAR - 1, term: m >= 6 ? 3 : 2 };
};
export function TermPicker({ value, onChange }: { value: Term; onChange: (t: Term) => void }) {
  const from = Math.min(THIS_YEAR - 6, value.year);
  const to = Math.max(THIS_YEAR + 6, value.year);
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Kỳ">
        <select className="field" value={value.term} onChange={(e) => onChange({ year: value.year, term: +e.target.value as TermNo })}>
          <option value={1}>Kỳ 1</option>
          <option value={2}>Kỳ 2</option>
          <option value={3}>Kỳ hè</option>
        </select>
      </Field>
      <Field label="Năm học">
        <select className="field" value={value.year} onChange={(e) => onChange({ year: +e.target.value, term: value.term })}>
          {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((y) => <option key={y} value={y}>{y}–{y + 1}</option>)}
        </select>
      </Field>
    </div>
  );
}

export const sortTerms = (s: Semester[]) => [...s].sort((a, b) => termOrder(b) - termOrder(a));
export function SemesterOptions({ semesters }: { semesters: Semester[] }) {
  return sortTerms(semesters).map((s) => <option key={s.id} value={s.id}>{termLabel(s)}</option>);
}

export function Note({ tone = "soft", children }: { tone?: "soft" | "warn" | "bad"; children: ReactNode }) {
  const c = { soft: "bg-soft text-ink", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad" }[tone];
  return <div className={`rounded-lg px-3 py-2.5 text-sm leading-relaxed ${c}`}>{children}</div>;
}

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-[15px]">
      <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}
