"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { applyChanges, diff, emptyData, hasContent, isEmpty, mergeLocal, readData } from "./data";
import { loadRemote, saveRemote, supabase } from "./remote";
import type { Data } from "./types";

const LOCAL_KEY = "so-diem:data";
const MOVED_KEY = "so-diem:da-chuyen";
const pendingKey = (uid: string) => `so-diem:pending:${uid}`;
const SAVE_DELAY = 1000;

export type Status = "saved" | "saving" | "error";
type Phase = "loading" | "login" | "loadError" | "ready";

interface Store {
  phase: Phase;
  loadError: string;
  data: Data;
  update: (fn: (d: Data) => Data) => void;
  status: Status;
  retry: () => void;
  email: string | null;
  /** Dữ liệu còn trên trình duyệt, chưa chuyển vào tài khoản. */
  localData: Data | null;
  moveLocal: () => void;
}
const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

function readLocal(): Data | null {
  const raw = localStorage.getItem(LOCAL_KEY);
  return raw ? readData(JSON.parse(raw)) : null;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [loadError, setLoadError] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [status, setStatus] = useState<Status>("saved");
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [localData, setLocalData] = useState<Data | null>(null);

  const now = useRef<Data | null>(null);
  /** Bản đã chắc chắn nằm trên máy chủ. */
  const base = useRef<Data | null>(null);
  const uid = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saving = useRef(false);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const id = uid.current;
    if (!supabase || !id || !now.current || !base.current || saving.current) return;
    const target = now.current;
    const changes = diff(base.current, target);
    saving.current = true;
    setStatus("saving");
    try {
      if (!isEmpty(changes)) await saveRemote(supabase, id, changes);
      if (uid.current !== id) return;
      base.current = target;
      if (now.current === target) {
        localStorage.removeItem(pendingKey(id));
        setStatus("saved");
      } else timer.current = setTimeout(flush, SAVE_DELAY);
    } catch {
      if (uid.current === id) setStatus("error");
    } finally {
      saving.current = false;
    }
  }, []);

  const update = useCallback((fn: (d: Data) => Data) => {
    if (!now.current) return;
    const next = fn(now.current);
    if (next === now.current) return;
    now.current = next;
    setData(next);
    try {
      if (uid.current) {
        // Giữ bản chưa lưu để không mất nếu trang bị đóng giữa chừng.
        localStorage.setItem(pendingKey(uid.current), JSON.stringify({ base: base.current, data: next }));
      } else {
        localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
        setStatus("saved");
      }
    } catch {
      if (!uid.current) setStatus("error");
    }
    if (uid.current) {
      setStatus("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY);
    }
  }, [flush]);

  const start = useCallback((d: Data) => {
    now.current = d;
    setData(d);
    setPhase("ready");
  }, []);

  const load = useCallback(async () => {
    setPhase("loading");
    setLoadError("");
    const id = uid.current;
    try {
      if (!supabase || !id) {
        start(readLocal() ?? emptyData());
        return;
      }
      const { data: remote, isNew } = await loadRemote(supabase);
      if (uid.current !== id) return;
      // Tài khoản mới: coi như máy chủ trống hoàn toàn để lần lưu đầu ghi đủ mọi dòng.
      base.current = isNew ? { ...remote, scenarios: [], settings: null as never } : remote;
      let next = remote;
      const raw = localStorage.getItem(pendingKey(id));
      if (raw) {
        const p = JSON.parse(raw) as { base: Data; data: Data };
        next = isNew ? readData(p.data) : applyChanges(remote, diff(p.base, readData(p.data)));
      }
      const local = readLocal();
      setLocalData(local && hasContent(local) ? local : null);
      start(next);
      void flush();
    } catch (e) {
      if (uid.current !== id) return;
      setLoadError(e instanceof Error ? e.message : String(e));
      setPhase("loadError");
    }
  }, [flush, start]);

  useEffect(() => {
    if (!supabase) {
      void load();
      return;
    }
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const next = session?.user ?? null;
      if (next && next.id === uid.current) return;
      clearTimeout(timer.current);
      uid.current = next?.id ?? null;
      now.current = base.current = null;
      setData(null);
      setStatus("saved");
      setUser(next ? { id: next.id, email: next.email ?? "" } : null);
      // Không gọi Supabase ngay trong callback này (tài liệu cảnh báo có thể bị khóa chéo).
      if (next) setTimeout(load, 0);
      else setPhase("login");
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  useEffect(() => {
    // Rời trang thì lưu ngay; có mạng lại thì thử lại.
    const hide = () => {
      if (document.visibilityState === "hidden" && now.current !== base.current) void flush();
    };
    const online = () => void flush();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("online", online);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("online", online);
    };
  }, [flush]);

  const moveLocal = useCallback(() => {
    if (!localData) return;
    update((d) => mergeLocal(d, localData));
    // Vẫn giữ một bản dự phòng trên máy.
    localStorage.setItem(MOVED_KEY, JSON.stringify(localData));
    localStorage.removeItem(LOCAL_KEY);
    setLocalData(null);
  }, [localData, update]);

  const retry = useCallback(() => {
    if (phase === "loadError") void load();
    else if (uid.current) void flush();
    else update((d) => ({ ...d }));
  }, [phase, load, flush, update]);

  return (
    <Ctx.Provider
      value={{ phase: phase === "ready" && !data ? "loading" : phase, loadError, data: data!, update, status, retry,
        email: user?.email ?? null, localData, moveLocal }}
    >
      {children}
    </Ctx.Provider>
  );
}
