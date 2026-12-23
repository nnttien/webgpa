"use client";
import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { useRef, useState } from "react";
import { COMPONENT_LABEL, DEFAULT_SETTINGS } from "@/lib/config";
import { readData, same, scaleError, weightsError } from "@/lib/data";
import { supabase } from "@/lib/remote";
import { useStore } from "@/lib/store";
import { COMPONENTS, type Data } from "@/lib/types";
import { Field, Note, NumberInput } from "./ui";

export default function Settings() {
  const { data, update, email, status } = useStore();
  const s = data.settings;
  // Trọng số và thang điểm chỉ áp dụng khi cả bộ hợp lệ, nên sửa trên bản nháp trước.
  const [weights, setWeights] = useState(s.weights);
  const [scale, setScale] = useState(s.scale);
  const [version, setVersion] = useState(0);
  const error = weightsError(weights) ?? scaleError(scale);
  const changed = !same(weights, s.weights) || !same(scale, s.scale);
  const reset = (to: Pick<typeof s, "weights" | "scale">) => { setWeights(to.weights); setScale(to.scale); setVersion((v) => v + 1); };

  return (
    <>
      <section className="card space-y-4 p-4" key={version}>
        <h2 className="text-lg font-semibold">Cách tính điểm</h2>
        <div>
          <p className="mb-2 text-[15px]">Trọng số (%)</p>
          <div className="grid grid-cols-4 gap-2">
            {COMPONENTS.map((k) => <Field key={k} label={COMPONENT_LABEL[k]}><NumberInput label={`Trọng số ${COMPONENT_LABEL[k]}`} integer max={100} value={weights[k]} onChange={(v) => setWeights({ ...weights, [k]: v! })} /></Field>)}
          </div>
        </div>
        <table className="w-full">
          <thead className="text-left text-sm text-muted"><tr><th className="w-14 pb-1 font-normal">Chữ</th><th className="pb-1 font-normal">Từ (hệ 10)</th><th className="pb-1 pl-3 font-normal">Hệ 4</th></tr></thead>
          <tbody>
            {scale.map((r, i) => {
              const set = (p: Partial<typeof r>) => setScale(scale.map((x, j) => (j === i ? { ...x, ...p } : x)));
              return (
                <tr key={r.letter}>
                  <td className="font-semibold">{r.letter}</td>
                  <td className="py-1"><NumberInput label={`${r.letter}: điểm hệ 10 tối thiểu`} max={10} value={r.min} onChange={(v) => set({ min: Math.round(v! * 10) / 10 })} /></td>
                  <td className="py-1 pl-3"><NumberInput label={`${r.letter}: điểm hệ 4`} max={4} value={r.grade4} onChange={(v) => set({ grade4: v! })} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {error && <Note tone="bad">{error}</Note>}
        <div className="flex flex-wrap gap-3">
          <button className="btn-main" disabled={!changed || !!error} onClick={() => update((d) => ({ ...d, settings: { ...d.settings, weights, scale } }))}>{changed ? "Áp dụng" : "Đang áp dụng"}</button>
          {changed && <button className="btn" onClick={() => reset(s)}>Bỏ thay đổi</button>}
          <button className="btn" onClick={() => reset(DEFAULT_SETTINGS)}>Về mặc định</button>
        </div>
        <p className="text-sm text-muted">Tổng tín chỉ và GPA mục tiêu sửa ở mục Mục tiêu.</p>
      </section>

      <Backup data={data} replace={(d) => { update(() => d); reset(d.settings); }} />

      <section className="card space-y-3 p-4">
        <h2 className="text-lg font-semibold">Nơi lưu</h2>
        {email ? (
          <>
            <p className="break-words">Đang đăng nhập: {email}</p>
            <button className="btn" onClick={() => {
              if (status === "saved" || confirm("Còn thay đổi chưa lưu lên máy chủ. Chúng được giữ trên máy này tới lần đăng nhập sau. Vẫn đăng xuất?")) void supabase!.auth.signOut({ scope: "local" });
            }}>Đăng xuất</button>
          </>
        ) : (
          <Note tone="warn">{Capacitor.isNativePlatform()
            ? "Dữ liệu chỉ nằm trong app trên máy này. Gỡ app hoặc xóa dữ liệu app là mất. Hãy xuất file sao lưu thường xuyên."
            : "Dữ liệu chỉ nằm trên trình duyệt của máy này. Xóa dữ liệu Safari là mất, và Safari có thể tự xóa nếu lâu không mở. Hãy xuất file sao lưu thường xuyên cho tới khi gắn Supabase."}</Note>
        )}
      </section>
    </>
  );
}

function Backup({ data, replace }: { data: Data; replace: (d: Data) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ bad: boolean; text: string } | null>(null);
  const save = async () => {
    setMsg(null);
    const text = JSON.stringify(data, null, 2);
    const name = `so-diem-${new Date().toLocaleDateString("sv")}.json`;
    if (Capacitor.isNativePlatform()) {
      // WebView của Android không tải file xuống được, nên mở bảng Chia sẻ để lưu vào Drive, Tệp...
      try {
        const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
        await Share.share({ title: name, files: [uri] });
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e);
        if (!/cancel/i.test(m)) setMsg({ bad: true, text: `Chưa xuất được file: ${m}` });
      }
      return;
    }
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const open = async (f: File) => {
    setMsg(null);
    try {
      const d = readData(JSON.parse(await f.text()));
      if (!confirm(`File có ${d.semesters.length} kỳ, ${d.courses.length} môn. Thay toàn bộ dữ liệu hiện tại (${data.courses.length} môn) bằng file này?`)) return;
      replace(d);
      setMsg({ bad: false, text: "Đã khôi phục từ file." });
    } catch (e) {
      setMsg({ bad: true, text: `Không đọc được file, dữ liệu hiện tại giữ nguyên. ${e instanceof SyntaxError ? "File không phải JSON." : (e as Error).message}` });
    }
  };
  return (
    <section className="card space-y-3 p-4">
      <h2 className="text-lg font-semibold">Sao lưu</h2>
      <div className="flex flex-wrap gap-3">
        <button className="btn" onClick={save}>Xuất file JSON</button>
        <button className="btn" onClick={() => file.current?.click()}>Nhập file JSON</button>
      </div>
      <input ref={file} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void open(f); }} />
      <div role="status">{msg && <Note tone={msg.bad ? "bad" : "soft"}>{msg.text}</Note>}</div>
    </section>
  );
}
