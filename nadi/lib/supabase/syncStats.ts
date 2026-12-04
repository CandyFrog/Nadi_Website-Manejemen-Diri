"use client";

import { createSupabaseBrowser } from "./client";
import type { DayLog, SocialPrivacy, StudySession, Task, TryoutScore } from "@/lib/types";
import { dateKey, streakOf } from "@/lib/utils";

let statTimer: ReturnType<typeof setTimeout> | null = null;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`nadi:${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Hitung ringkasan stat bulanan dari cache lokal lalu upsert ke tabel `user_stats` Supabase. */
export function scheduleStatsSync() {
  if (statTimer) clearTimeout(statTimer);
  statTimer = setTimeout(async () => {
    const supabase = createSupabaseBrowser();
    if (!supabase) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const logs = readJson<Record<string, DayLog>>("logs", {});
    const study = readJson<StudySession[]>("study", []);
    const tasks = readJson<Task[]>("tasks", []);
    const tryouts = readJson<TryoutScore[]>("tryouts", []);
    const privacy = readJson<Partial<SocialPrivacy>>("social_privacy", {});

    const monthPrefix = dateKey().slice(0, 7);
    let monthlyWorkouts = 0;
    let monthlySnbtDays = 0;
    for (const [k, v] of Object.entries(logs)) {
      if (k.startsWith(monthPrefix)) {
        if (v.workout) monthlyWorkouts++;
        if (v.snbt) monthlySnbtDays++;
      }
    }

    const monthlyStudyMins = study
      .filter((s) => s.date.startsWith(monthPrefix))
      .reduce((acc, s) => acc + s.minutes, 0);
    const tasksDone = tasks.filter((t) => t.status === "done").length;
    const latestTryout = [...tryouts].sort((a, b) => a.date.localeCompare(b.date)).pop()?.score ?? null;

    await supabase.from("user_stats").upsert(
      {
        user_id: user.id,
        streak: streakOf(logs),
        monthly_workouts: monthlyWorkouts,
        monthly_snbt_days: monthlySnbtDays,
        monthly_study_minutes: monthlyStudyMins,
        tasks_done: tasksDone,
        latest_tryout: latestTryout,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );

    if (privacy.username) {
      await supabase
        .from("profiles")
        .update({
          username: privacy.username.trim().toLowerCase(),
          status_text: privacy.statusText ?? "",
          share_stats: privacy.shareStats ?? true,
          share_workout: privacy.shareWorkout ?? true,
          share_snbt: privacy.shareSnbt ?? true,
          share_tasks: privacy.shareTasks ?? true,
        })
        .eq("id", user.id);
    }
  }, 500);
}
