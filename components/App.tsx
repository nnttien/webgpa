"use client";
import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from "@capacitor/core";
import dynamic from "next/dynamic";
import { useEffect, useState, type FormEvent } from "react";
import { cumulative, gpaOf } from "@/lib/gpa";
import { rankOf } from "@/lib/grade";
import { supabase } from "@/lib/remote";
import { StoreProvider, useStore } from "@/lib/store";
import { fmt } from "@/lib/text";
import Goals from "./Goals";
import Predict from "./Predict";
import Settings from "./Settings";
import Transcript from "./Transcript";
import { Field, Note } from "./ui";

const Charts = dynamic(() => import("./Charts"), { ssr: false, loading: () => <p className="py-10 text-center text-muted">Đang mở biểu đồ…</p> });

const TABS = [
  { id: "real", label: "Bảng điểm", icon: "M5 4h14v16H5zM9 9h6M9 13h6M9 17h3" },
  { id: "predict", label: "Dự đoán", icon: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3" },
  { id: "goal", label: "Mục tiêu", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8" },
  { id: "chart", label: "Biểu đồ", icon: "M4 20h16M7 16v-5M12 16V5M17 16V9" },
  { id: "settings", label: "Cài đặt", icon: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function App() {
  return <StoreProvider><Shell /></StoreProvider>;
}

function Shell() {
  const { phase, loadError, retry } = useStore();
  if (phase === "loading") return <p className="p-10 text-center text-muted" role="status">Đang mở sổ điểm…</p>;
  if (phase === "login") return <Login />;
  if (phase === "loadError")
    return (
      <main className="mx-auto max-w-md space-y-4 p-6 pt-16">
        <h1 className="text-xl font-semibold">Chưa mở được dữ liệu</h1>
        <p>Dữ liệu của bạn vẫn còn nguyên. Kiểm tra mạng rồi thử lại. Nếu vừa gắn Supabase, hãy chắc chắn đã chạy file SQL tạo bảng.</p>
        <Note tone="bad">{loadError}</Note>
        <button className="btn-main" onClick={retry}>Thử lại</button>
      </main>
    );
  return <Main />;
}

function Main() {
  const { data, status, retry, email, localData, moveLocal } = useStore();
  const [tab, setTab] = useState<Tab>("real");
  const sum = cumulative(data);
  const gpa = gpaOf(sum);
  useEffect(() => {
    // Đầu trang màu xanh đậm nên chữ trên thanh trạng thái Android phải sáng.
    if (Capacitor.isNativePlatform()) void SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.StatusBar });
  }, []);
  const go = (t: Tab) => { setTab(t); window.scrollTo(0, 0); };
  return (
    <div className="mx-auto max-w-2xl pb-28">
      <header className="bg-board px-4 pb-5 pt-[max(1rem,env(safe-area-inset-top))] text-white sm:rounded-b-2xl">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-base font-semibold">Sổ điểm của tôi</h1>
          <span role="status" className="text-sm text-white/85">
            {status === "saving" ? "Đang lưu…" : status === "saved" ? (email ? "Đã lưu" : "Đã lưu trên máy này") : (
              <button className="min-h-11 font-semibold text-white underline" onClick={retry}>Lỗi lưu, thử lại</button>
            )}
          </span>
        </div>
        <div className="mt-3 flex items-end justify-between gap-4">
          <div>
            <p className="text-sm text-white/85">GPA tích lũy</p>
            <p className="text-5xl font-semibold leading-tight">{fmt(gpa, 2)}</p>
          </div>
          <dl className="space-y-1 pb-1.5 text-right text-sm">
            <div><dt className="inline text-white/85">Xếp loại </dt><dd className="inline font-semibold">{gpa === null ? "chưa có" : rankOf(gpa)}</dd></div>
            <div><dt className="inline text-white/85">Tín chỉ </dt><dd className="inline font-semibold">{sum.credits}/{data.settings.programCredits}</dd></div>
          </dl>
        </div>
      </header>

      <main className="space-y-5 px-4 pt-5">
        {localData && (
          <div className="card space-y-3 p-4">
            <p>Trên trình duyệt này còn {localData.courses.length} môn nhập trước khi đăng nhập. Chuyển vào tài khoản?</p>
            <button className="btn-main" onClick={moveLocal}>Chuyển lên tài khoản</button>
          </div>
        )}
        {tab === "real" && <Transcript />}
        {tab === "predict" && <Predict />}
        {tab === "goal" && <Goals />}
        {tab === "chart" && <Charts />}
        {tab === "settings" && <Settings />}
      </main>

      <nav aria-label="Các mục" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto grid max-w-2xl grid-cols-5">
          {TABS.map((t) => (
            <li key={t.id}>
              <button aria-current={tab === t.id ? "page" : undefined} onClick={() => go(t.id)}
                className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-xs ${tab === t.id ? "font-semibold text-accent" : "text-muted"}`}>
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={tab === t.id ? 2.2 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.icon} /></svg>
                {t.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError(error.code === "invalid_credentials" ? "Email hoặc mật khẩu không đúng." : `Không đăng nhập được: ${error.message}`);
      setBusy(false);
    }
  };
  return (
    <main className="mx-auto max-w-sm p-6 pt-20">
      <h1 className="text-2xl font-semibold">Sổ điểm của tôi</h1>
      <p className="mt-1 text-muted">Đăng nhập bằng tài khoản của chủ sổ.</p>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        <Field label="Email"><input className="field" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Mật khẩu"><input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <div role="alert"><Note tone="bad">{error}</Note></div>}
        <button className="btn-main w-full" disabled={busy}>{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
      </form>
    </main>
  );
}
