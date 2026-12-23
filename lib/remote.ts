import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { emptyData, readData, TABLES, type Changes, type Table } from "./data";
import type { Course, Data, PredictedCourse } from "./types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** null khi chưa gắn Supabase: web chạy ở chế độ lưu trên trình duyệt. */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

const DB: Record<Table, string> = {
  semesters: "semesters", scenarios: "scenarios", courses: "courses", predicted: "predicted_courses",
};

function toRow(t: Table, r: object): object {
  if (t === "courses") {
    const { semesterId, noGpa, ...rest } = r as Course;
    return { ...rest, semester_id: semesterId, no_gpa: noGpa };
  }
  if (t === "predicted") {
    const { scenarioId, ...rest } = r as PredictedCourse;
    return { ...rest, scenario_id: scenarioId };
  }
  return r;
}

export async function loadRemote(db: SupabaseClient): Promise<{ data: Data; isNew: boolean }> {
  const get = async (table: string) => {
    const { data, error } = await db.from(table).select("*");
    if (error) throw new Error(error.message);
    return data as Record<string, unknown>[];
  };
  const [semesters, scenarios, courses, predicted, settings] = await Promise.all(
    [...TABLES.map((t) => DB[t]), "settings"].map(get),
  );
  // Dòng settings luôn được ghi ở lần lưu đầu tiên, nên thiếu nó nghĩa là tài khoản mới.
  if (!settings.length) return { data: emptyData(), isNew: true };
  return {
    isNew: false,
    data: readData({
      semesters,
      scenarios,
      courses: courses.map((c) => ({ ...c, semesterId: c.semester_id, noGpa: c.no_gpa })),
      predicted: predicted.map((p) => ({ ...p, scenarioId: p.scenario_id })),
      settings: settings[0].data,
    }),
  };
}

/** Ghi bảng cha trước, bảng con sau; xóa thì ngược lại. Gọi lại nhiều lần vẫn an toàn. */
export async function saveRemote(db: SupabaseClient, userId: string, c: Changes) {
  const check = ({ error }: { error: { message: string } | null }) => {
    if (error) throw new Error(error.message);
  };
  for (const t of TABLES) {
    if (!c.upsert[t].length) continue;
    const rows = c.upsert[t].map((r) => ({ ...toRow(t, r), user_id: userId }));
    check(await db.from(DB[t]).upsert(rows, { onConflict: "user_id,id" }));
  }
  for (const t of [...TABLES].reverse()) {
    for (let i = 0; i < c.remove[t].length; i += 100)
      check(await db.from(DB[t]).delete().in("id", c.remove[t].slice(i, i + 100)));
  }
  // Ghi sau cùng: có settings nghĩa là lần lưu đầu đã trọn vẹn.
  if (c.settings) check(await db.from("settings").upsert({ user_id: userId, data: c.settings }));
}
