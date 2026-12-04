"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check, Copy, Dumbbell, Eye, EyeOff, Flame, BookOpen, ListChecks,
  Share2, Shield, UserPlus, Users, X,
} from "lucide-react";
import { Empty, PageHeader } from "@/components/ui";
import { useStore } from "@/lib/useStore";
import { createSupabaseBrowser } from "@/lib/supabase/client";
import type { DayLog, FriendProfile, SocialPrivacy, StudySession, Task, TryoutScore } from "@/lib/types";
import { MONTHS, cn, dateKey, streakOf, uid } from "@/lib/utils";

const DEFAULT_PRIVACY: SocialPrivacy = {
  username: "izar.nadi",
  statusText: "Lagi fokus ngejar target bulan ini",
  shareStats: true,
  shareWorkout: true,
  shareSnbt: true,
  shareTasks: true,
};

interface DbProfile {
  id: string;
  username: string;
  display_name: string;
  status_text: string;
  share_stats: boolean;
  share_workout: boolean;
  share_snbt: boolean;
  share_tasks: boolean;
}

interface DbStats {
  user_id: string;
  streak: number;
  monthly_workouts: number;
  monthly_snbt_days: number;
  monthly_study_minutes: number;
  tasks_done: number;
  latest_tryout: number | null;
}

export default function SocialPage() {
  const [privacy, setPrivacy, r1] = useStore<SocialPrivacy>("social_privacy", DEFAULT_PRIVACY);
  const [localFriends, setLocalFriends, r2] = useStore<FriendProfile[]>("friends", []);
  const [logs, , r3] = useStore<Record<string, DayLog>>("logs", {});
  const [study, , r4] = useStore<StudySession[]>("study", []);
  const [tasks, , r5] = useStore<Task[]>("tasks", []);
  const [tryouts, , r6] = useStore<TryoutScore[]>("tryouts", []);
  const [profileName, , r7] = useStore<string>("profile_name", "Pengguna");

  const [cloudUserId, setCloudUserId] = useState<string | null>(null);
  const [cloudFriends, setCloudFriends] = useState<FriendProfile[]>([]);
  const [friendMsg, setFriendMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [friendInput, setFriendInput] = useState("");
  const [copied, setCopied] = useState(false);

  const loadCloudSocial = useCallback(async (uidMe: string) => {
    const supabase = createSupabaseBrowser();
    if (!supabase) return;

    const { data: myProf } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", uidMe)
      .maybeSingle();

    if (myProf) {
      const p = myProf as DbProfile;
      setPrivacy({
        username: p.username,
        statusText: p.status_text || "",
        shareStats: p.share_stats,
        shareWorkout: p.share_workout,
        shareSnbt: p.share_snbt,
        shareTasks: p.share_tasks,
      });
    }

    const { data: ships } = await supabase
      .from("friendships")
      .select("id, requester_id, addressee_id, status")
      .or(`requester_id.eq.${uidMe},addressee_id.eq.${uidMe}`);

    if (!ships || ships.length === 0) {
      setCloudFriends([]);
      return;
    }

    const otherIds = ships.map((s) => (s.requester_id === uidMe ? s.addressee_id : s.requester_id));
    const [{ data: profs }, { data: stats }] = await Promise.all([
      supabase.from("profiles").select("*").in("id", otherIds),
      supabase.from("user_stats").select("*").in("user_id", otherIds),
    ]);

    const profMap = new Map<string, DbProfile>((profs || []).map((p) => [p.id as string, p as DbProfile]));
    const statMap = new Map<string, DbStats>((stats || []).map((s) => [s.user_id as string, s as DbStats]));

    const mapped: FriendProfile[] = ships
      .filter((s) => !(s.status === "pending" && s.requester_id === uidMe)) // tampilkan accepted + incoming pending
      .map((s) => {
        const otherId = s.requester_id === uidMe ? s.addressee_id : s.requester_id;
        const p = profMap.get(otherId);
        const st = statMap.get(otherId);
        return {
          id: s.id as string,
          username: p?.username || "pengguna",
          displayName: p?.display_name || p?.username || "Teman",
          statusText: p?.status_text || "",
          status: s.status as "accepted" | "pending",
          shareStats: p?.share_stats ?? false,
          shareWorkout: p?.share_workout ?? false,
          shareSnbt: p?.share_snbt ?? false,
          shareTasks: p?.share_tasks ?? false,
          stats: {
            streak: st?.streak ?? 0,
            monthlyWorkouts: st?.monthly_workouts ?? 0,
            monthlySnbtDays: st?.monthly_snbt_days ?? 0,
            monthlyStudyMinutes: st?.monthly_study_minutes ?? 0,
            tasksDone: st?.tasks_done ?? 0,
            latestTryout: st?.latest_tryout ?? undefined,
          },
        };
      });

    setCloudFriends(mapped);
  }, [setPrivacy]);

  useEffect(() => {
    const supabase = createSupabaseBrowser();
    if (!supabase) return;

    let ch1: ReturnType<typeof supabase.channel> | null = null;
    let ch2: ReturnType<typeof supabase.channel> | null = null;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      setCloudUserId(user.id);
      loadCloudSocial(user.id);

      ch1 = supabase
        .channel(`nadi-friendships-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "friendships" }, () => {
          loadCloudSocial(user.id);
        })
        .subscribe();

      ch2 = supabase
        .channel(`nadi-user-stats-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "user_stats" }, () => {
          loadCloudSocial(user.id);
        })
        .subscribe();
    });

    return () => {
      if (ch1) supabase.removeChannel(ch1);
      if (ch2) supabase.removeChannel(ch2);
    };
  }, [loadCloudSocial]);

  if (!(r1 && r2 && r3 && r4 && r5 && r6 && r7)) return <div className="h-64" />;

  const now = new Date();
  const monthPrefix = dateKey(now).slice(0, 7);
  const streak = streakOf(logs);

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
  const latestTryout = [...tryouts].sort((a, b) => a.date.localeCompare(b.date)).pop()?.score;

  const friends = cloudUserId ? cloudFriends : localFriends;
  const accepted = friends.filter((f) => f.status === "accepted");
  const pending = friends.filter((f) => f.status === "pending");

  const addFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFriendMsg(null);
    const clean = friendInput.trim().replace(/^@/, "").toLowerCase();
    if (!clean) return;

    if (cloudUserId) {
      const supabase = createSupabaseBrowser();
      if (!supabase) return;
      const { data: target } = await supabase
        .from("profiles")
        .select("id, username")
        .eq("username", clean)
        .maybeSingle();

      if (!target) {
        setFriendMsg({ ok: false, text: `Username @${clean} tidak ditemukan.` });
        return;
      }
      if (target.id === cloudUserId) {
        setFriendMsg({ ok: false, text: "Tidak bisa menambahkan diri sendiri." });
        return;
      }
      const { error } = await supabase.from("friendships").insert({
        requester_id: cloudUserId,
        addressee_id: target.id,
        status: "pending",
      });
      if (error) {
        setFriendMsg({ ok: false, text: "Permintaan sudah dikirim atau kalian sudah berteman." });
      } else {
        setFriendMsg({ ok: true, text: `Permintaan pertemanan dikirim ke @${clean}!` });
        setFriendInput("");
      }
      return;
    }

    if (localFriends.some((f) => f.username.toLowerCase() === clean)) {
      setFriendInput("");
      return;
    }
    setLocalFriends([
      {
        id: uid(),
        username: clean,
        displayName: clean,
        statusText: "Baru bergabung di Nadi",
        status: "accepted",
        shareStats: true,
        shareWorkout: true,
        shareSnbt: true,
        shareTasks: true,
        stats: {
          streak: Math.floor(Math.random() * 10) + 1,
          monthlyWorkouts: Math.floor(Math.random() * 12) + 2,
          monthlySnbtDays: Math.floor(Math.random() * 15) + 3,
          monthlyStudyMinutes: (Math.floor(Math.random() * 10) + 2) * 60,
          tasksDone: Math.floor(Math.random() * 10) + 1,
        },
      },
      ...localFriends,
    ]);
    setFriendInput("");
  };

  const acceptFriend = async (id: string) => {
    if (cloudUserId) {
      const supabase = createSupabaseBrowser();
      if (!supabase) return;
      await supabase.from("friendships").update({ status: "accepted" }).eq("id", id);
      loadCloudSocial(cloudUserId);
      return;
    }
    setLocalFriends(localFriends.map((f) => (f.id === id ? { ...f, status: "accepted" } : f)));
  };

  const removeFriend = async (id: string) => {
    if (cloudUserId) {
      const supabase = createSupabaseBrowser();
      if (!supabase) return;
      await supabase.from("friendships").delete().eq("id", id);
      loadCloudSocial(cloudUserId);
      return;
    }
    setLocalFriends(localFriends.filter((f) => f.id !== id));
  };

  const copySummary = async () => {
    const lines = [
      `Nadi Wrapped — ${MONTHS[now.getMonth()]} ${now.getFullYear()} (${profileName})`,
      `🔥 Streak: ${streak} hari`,
      privacy.shareWorkout ? `💪 Workout: ${monthlyWorkouts} hari` : null,
      privacy.shareSnbt ? `📚 Belajar SNBT: ${(monthlyStudyMins / 60).toFixed(1)} jam (${monthlySnbtDays} hari)${latestTryout ? ` · Tryout: ${latestTryout}` : ""}` : null,
      privacy.shareTasks ? `✅ Tugas selesai: ${tasksDone}` : null,
    ].filter(Boolean);
    await navigator.clipboard?.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <PageHeader
        title="Sosial & Teman"
        subtitle={
          cloudUserId
            ? "Terhubung ke Supabase Realtime — stat dan aktivitas teman tersinkron otomatis."
            : "Bagikan stat bulananmu seperti Spotify Friend Activity, dengan kontrol privasi penuh."
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Left: Shareable Monthly Card & Privacy Toggles */}
        <div className="space-y-4">
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-pink-500 via-rose-500 to-amber-400 p-5 text-white shadow-xl shadow-pink-500/25">
            <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/15 blur-2xl" />
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-white/80">
                  Nadi Wrapped · {MONTHS[now.getMonth()]}
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-bold">{profileName}</h2>
                <p className="text-xs text-white/85">@{privacy.username}</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-xs font-bold backdrop-blur-sm">
                <Flame size={13} /> {streak}h
              </span>
            </div>

            {privacy.statusText && (
              <p className="mt-3 rounded-xl bg-white/15 px-3 py-1.5 text-xs italic backdrop-blur-sm">
                &ldquo;{privacy.statusText}&rdquo;
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-white/15 p-2.5 backdrop-blur-sm">
                <p className="text-white/80">Workout</p>
                <p className="font-display text-lg font-bold">
                  {privacy.shareStats && privacy.shareWorkout ? `${monthlyWorkouts} hari` : "Privat"}
                </p>
              </div>
              <div className="rounded-xl bg-white/15 p-2.5 backdrop-blur-sm">
                <p className="text-white/80">Belajar SNBT</p>
                <p className="font-display text-lg font-bold">
                  {privacy.shareStats && privacy.shareSnbt ? `${(monthlyStudyMins / 60).toFixed(1)} jam` : "Privat"}
                </p>
              </div>
              <div className="rounded-xl bg-white/15 p-2.5 backdrop-blur-sm">
                <p className="text-white/80">Tugas selesai</p>
                <p className="font-display text-lg font-bold">
                  {privacy.shareStats && privacy.shareTasks ? tasksDone : "Privat"}
                </p>
              </div>
              <div className="rounded-xl bg-white/15 p-2.5 backdrop-blur-sm">
                <p className="text-white/80">Tryout terakhir</p>
                <p className="font-display text-lg font-bold">
                  {privacy.shareStats && privacy.shareSnbt ? (latestTryout ?? "—") : "Privat"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={copySummary}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-pink-600 shadow-sm transition-transform active:scale-95"
            >
              {copied ? <><Check size={14} /> Tersalin ke clipboard!</> : <><Copy size={14} /> Salin Ringkasan Stat</>}
            </button>
          </section>

          <section className="card space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Shield size={18} className="text-pink-500" /> Kontrol Privasi
            </h2>
            <div>
              <label htmlFor="soc-user" className="label">Username publik</label>
              <input
                id="soc-user"
                className="input"
                value={privacy.username}
                onChange={(e) => setPrivacy({ ...privacy, username: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="soc-status" className="label">Status aktivitas (tampil ke teman)</label>
              <input
                id="soc-status"
                className="input"
                placeholder="mis. Lagi fokus SNBT..."
                value={privacy.statusText}
                onChange={(e) => setPrivacy({ ...privacy, statusText: e.target.value })}
              />
            </div>

            <div className="space-y-2 border-t border-line pt-3 text-sm">
              <PrivacyToggle
                label="Bagikan stat bulanan ke teman"
                checked={privacy.shareStats}
                onChange={(v) => setPrivacy({ ...privacy, shareStats: v })}
              />
              <PrivacyToggle
                label="Tampilkan stat Workout"
                checked={privacy.shareWorkout}
                disabled={!privacy.shareStats}
                onChange={(v) => setPrivacy({ ...privacy, shareWorkout: v })}
              />
              <PrivacyToggle
                label="Tampilkan jam belajar & tryout SNBT"
                checked={privacy.shareSnbt}
                disabled={!privacy.shareStats}
                onChange={(v) => setPrivacy({ ...privacy, shareSnbt: v })}
              />
              <PrivacyToggle
                label="Tampilkan jumlah tugas selesai"
                checked={privacy.shareTasks}
                disabled={!privacy.shareStats}
                onChange={(v) => setPrivacy({ ...privacy, shareTasks: v })}
              />
            </div>
          </section>
        </div>

        {/* Right: Add Friend + Friend Activity */}
        <div className="space-y-4 lg:col-span-2">
          <form onSubmit={addFriend} className="card space-y-2">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[200px] flex-1">
                <label htmlFor="add-f" className="label">Tambah teman lewat username</label>
                <input
                  id="add-f"
                  className="input"
                  placeholder="mis. @raka.dev"
                  value={friendInput}
                  onChange={(e) => setFriendInput(e.target.value)}
                />
              </div>
              <button className="btn btn-primary" disabled={!friendInput.trim()}>
                <UserPlus size={16} /> Tambah Teman
              </button>
            </div>
            {friendMsg && (
              <p className={cn("text-xs font-medium", friendMsg.ok ? "text-leaf" : "text-danger")}>
                {friendMsg.text}
              </p>
            )}
          </form>

          {pending.length > 0 && (
            <section className="card space-y-2">
              <h2 className="text-sm font-semibold text-muted">Permintaan Pertemanan ({pending.length})</h2>
              {pending.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-3 rounded-2xl bg-paper/80 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold">{f.displayName}</p>
                    <p className="text-xs text-muted">@{f.username}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => acceptFriend(f.id)} className="btn btn-primary px-3 py-1.5 text-xs">
                      <Check size={14} /> Terima
                    </button>
                    <button type="button" onClick={() => removeFriend(f.id)} className="btn btn-ghost px-2.5 py-1.5 text-xs">
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          <section className="card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Users size={18} className="text-amber-500" /> Aktivitas Teman Bulan Ini
              </h2>
              <span className="chip">{accepted.length} teman</span>
            </div>

            {accepted.length === 0 ? (
              <Empty>Belum ada teman. Bagikan username @{privacy.username} atau tambah teman di atas.</Empty>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {accepted.map((f) => (
                  <article key={f.id} className="rounded-2xl border border-line bg-paper/60 p-4 transition-colors hover:border-pink-300">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-amber-400 font-display text-sm font-bold text-white">
                          {f.displayName.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold">{f.displayName}</h3>
                          <p className="truncate text-xs text-muted">@{f.username}</p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                        <Flame size={12} /> {f.stats.streak}h
                      </span>
                    </div>

                    {f.statusText && (
                      <p className="mt-2.5 text-xs text-muted">{f.statusText}</p>
                    )}

                    {!f.shareStats ? (
                      <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-surface px-3 py-2 text-xs text-muted">
                        <EyeOff size={13} /> Stat bulanan disembunyikan
                      </p>
                    ) : (
                      <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-xs">
                        <div className="rounded-xl bg-surface p-2">
                          <Dumbbell size={13} className="mx-auto mb-0.5 text-leaf" />
                          <p className="font-bold">{f.shareWorkout ? `${f.stats.monthlyWorkouts}x` : "—"}</p>
                          <p className="text-[10px] text-muted">Workout</p>
                        </div>
                        <div className="rounded-xl bg-surface p-2">
                          <BookOpen size={13} className="mx-auto mb-0.5 text-sky" />
                          <p className="font-bold">
                            {f.shareSnbt ? `${(f.stats.monthlyStudyMinutes / 60).toFixed(0)}j` : "—"}
                          </p>
                          <p className="text-[10px] text-muted">SNBT</p>
                        </div>
                        <div className="rounded-xl bg-surface p-2">
                          <ListChecks size={13} className="mx-auto mb-0.5 text-pink-500" />
                          <p className="font-bold">{f.shareTasks ? f.stats.tasksDone : "—"}</p>
                          <p className="text-[10px] text-muted">Tugas</p>
                        </div>
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
                      <span className="flex items-center gap-1">
                        {f.shareStats ? <><Eye size={12} /> Berbagi stat</> : <><Share2 size={12} /> Privat</>}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFriend(f.id)}
                        className="text-danger hover:underline"
                      >
                        Hapus teman
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function PrivacyToggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className={cn("flex cursor-pointer items-center justify-between gap-3", disabled && "opacity-50")}>
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-line accent-pink-500"
      />
    </label>
  );
}
