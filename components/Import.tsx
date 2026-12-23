"use client";
import { useMemo, useRef, useState } from "react";
import { COMPONENT_LABEL } from "@/lib/config";
import { newId } from "@/lib/data";
import { applyImport, parseCourses, planImport, TEMPLATE } from "@/lib/import";
import { useStore } from "@/lib/store";
import { fmtShort, termLabel, termOrder } from "@/lib/text";
import { COMPONENTS, type Term } from "@/lib/types";
import { currentTerm, Note, TermPicker } from "./ui";

const ACTION = { add: "Thêm mới", update: "Cập nhật", move: "Chuyển kỳ" };

export default function Import({ onClose }: { onClose: () => void }) {
  const { data, update } = useStore();
  const [text, setText] = useState("");
  const [term, setTerm] = useState<Term>(currentTerm());
  const [fileError, setFileError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const { plan, errors } = useMemo(() => {
    const r = parseCourses(text, term);
    return { plan: planImport(r.rows, data), errors: r.errors };
  }, [text, term, data]);
  const groups = [...new Set(plan.map((p) => termOrder(p.row.term)))].sort((a, b) => b - a);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Nhập danh sách môn</h2>
        <button className="btn" onClick={onClose}>Đóng</button>
      </div>
      <p className="leading-relaxed text-muted">
        Dán bảng chép từ Excel, Google Trang tính hoặc Ghi chú, hay chọn file CSV. Mỗi dòng một môn. Điểm chưa có thì để trống.
      </p>
      <textarea className="field min-h-44 py-2.5 leading-relaxed" aria-label="Danh sách môn" autoCapitalize="off" autoCorrect="off" spellCheck={false}
        placeholder={"Kỳ;Mã môn;Tên môn;TC;CC;KT1;KT2;CK\nKỳ 1, 2025–2026;MON01;Tên môn;3;10;8;8;8,5"}
        value={text} onChange={(e) => setText(e.target.value)} />
      <div className="grid grid-cols-2 gap-3">
        <button className="btn" onClick={() => file.current?.click()}>Chọn file CSV</button>
        <button className="btn" disabled={!!text.trim()} onClick={() => setText(TEMPLATE)}>Điền mẫu</button>
      </div>
      <input ref={file} type="file" accept=".csv,.tsv,.txt,text/*" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        const t = await f.text();
        const binary = t.includes("\u0000") || t.startsWith("PK");
        setFileError(binary ? "File này không phải CSV. Hãy mở bằng Trang tính hoặc Numbers rồi xuất ra CSV, hoặc chép bảng và dán vào ô trên." : "");
        if (!binary) setText(t);
      }} />
      {fileError && <Note tone="bad">{fileError}</Note>}
      <div>
        <p className="mb-2 text-sm text-muted">Dòng nào không ghi kỳ thì cho vào:</p>
        <TermPicker value={term} onChange={setTerm} />
      </div>

      {errors.length > 0 && (
        <Note tone="bad">
          <p className="font-semibold">{errors.length} dòng chưa đọc được, sẽ bị bỏ qua:</p>
          <ul className="mt-1 list-disc pl-5">{errors.map((e, i) => <li key={i}>Dòng {e.line}: {e.message}</li>)}</ul>
        </Note>
      )}
      {plan.length > 0 && (
        <>
          <h3 className="font-semibold">Xem trước {plan.length} môn</h3>
          {groups.map((g) => {
            const rows = plan.filter((p) => termOrder(p.row.term) === g);
            return (
              <section key={g}>
                <h4 className="mb-2 text-[15px] font-medium">{termLabel(rows[0].row.term)}</h4>
                <ul className="card divide-y divide-line">
                  {rows.map(({ row, action, existing }) => {
                    const from = action === "move" && data.semesters.find((s) => s.id === existing!.semesterId);
                    return (
                      <li key={row.line} className="px-4 py-2.5">
                        <div className="flex justify-between gap-3">
                          <span className="font-medium">{row.name}</span>
                          <span className={`shrink-0 text-sm ${action === "add" ? "text-muted" : "font-medium text-accent"}`}>{ACTION[action]}</span>
                        </div>
                        <p className="text-sm text-muted">
                          {[row.code, `${row.credits} TC`,
                            ...COMPONENTS.filter((k) => row.scores[k] !== undefined).map((k) => `${COMPONENT_LABEL[k]} ${row.scores[k] === "V" ? "V" : fmtShort(row.scores[k] as number)}`),
                            row.noGpa && "không tính GPA", from && `từ ${termLabel(from)}`].filter(Boolean).join(" · ")}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          <button className="btn-main w-full" onClick={() => { update((d) => applyImport(plan, d, newId)); onClose(); }}>Nhập {plan.length} môn</button>
        </>
      )}
    </>
  );
}
