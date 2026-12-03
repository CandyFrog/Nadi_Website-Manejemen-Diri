import { dateKey, uid } from "./utils";
import type {
  CalendarEvent, DayLog, FriendProfile, Goal, QuickNote, Routine, StudySession, Task, Transaction, TryoutScore, WorkoutProgram,
} from "./types";

/** Isi data contoh ke localStorage (buat screenshot README / demo). */
export function seedDemoData() {
  const logs: Record<string, DayLog> = {};
  for (let i = 1; i <= 90; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const r = Math.random();
    if (r < 0.2) logs[dateKey(d)] = { workout: false, snbt: false, rest: true };
    else if (r < 0.45) logs[dateKey(d)] = { workout: true, snbt: false };
    else if (r < 0.65) logs[dateKey(d)] = { workout: false, snbt: true };
    else if (r < 0.9) logs[dateKey(d)] = { workout: true, snbt: true };
  }

  const inDays = (n: number, h = 23, m = 59) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    d.setHours(h, m, 0, 0);
    return `${dateKey(d)}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  };

  const tasks: Task[] = [
    { id: uid(), title: "Laporan Praktikum Fisika", category: "Sekolah", deadline: inDays(1, 20, 0), description: "Bab gelombang, minimal 5 halaman + grafik.", status: "progress" },
    { id: uid(), title: "Tryout SNBT #4 (Penalaran Umum)", category: "SNBT", deadline: inDays(3, 9, 0), description: "Kerjakan dengan timer, review semua soal salah.", status: "todo" },
    { id: uid(), title: "Rapikan README repo Nadi", category: "Proyek", deadline: inDays(5, 18, 0), description: "Tambah screenshot dan daftar fitur.", status: "todo" },
    { id: uid(), title: "Tugas Bahasa Indonesia", category: "Sekolah", deadline: inDays(-1, 12, 0), description: "Resensi buku.", status: "done" },
  ];

  const today = dateKey();
  const transactions: Transaction[] = [
    { id: uid(), date: today, amount: 500000, type: "in", category: "Uang saku", note: "Uang saku bulanan" },
    { id: uid(), date: today, amount: 25000, type: "out", category: "Makan/Jajan", note: "Makan siang" },
    { id: uid(), date: today, amount: 12000, type: "out", category: "Transport", note: "Ojek" },
    { id: uid(), date: today, amount: 100000, type: "out", category: "Tabungan", note: "Nabung" },
  ];

  const weekdays = [1, 2, 3, 4, 5];
  const routines: Routine[] = [
    { id: uid(), time: "06:30", title: "Berangkat sekolah", days: weekdays },
    { id: uid(), time: "15:30", title: "Workout", days: [1, 3, 5, 6] },
    { id: uid(), time: "19:30", title: "Latihan soal SNBT", days: [0, 1, 2, 3, 4, 5, 6] },
    { id: uid(), time: "22:00", title: "Review & tidur", days: [0, 1, 2, 3, 4, 5, 6] },
  ];

  const goals: Goal[] = [
    { id: uid(), title: "Skor tryout SNBT tembus 650+", note: "Rata-rata tryout sekarang ~580", progress: 40 },
    { id: uid(), title: "Tabungan terkumpul Rp 3.000.000", note: "", progress: 25 },
    { id: uid(), title: "Bikin 5 repo solid di GitHub", note: "Nadi = repo #1", progress: 20 },
  ];

  const programs: WorkoutProgram[] = [
    { id: uid(), name: "Push", target: "Bench 4x8, OHP 3x10, Dips 3x12" },
    { id: uid(), name: "Pull", target: "Row 4x8, Pull-up 3xmax, Curl 3x12" },
    { id: uid(), name: "Legs", target: "Squat 4x8, RDL 3x10, Calf 4x15" },
  ];

  const events: CalendarEvent[] = [
    { id: uid(), date: today, time: "16:00", title: "Diskusi kelompok proyek", note: "Bahas pembagian slide presentasi" },
    { id: uid(), date: inDays(2, 9, 0).slice(0, 10), time: "09:00", title: "Tryout Akbar SNBT", note: "Siapkan timer & kertas coretan" },
  ];

  const study: StudySession[] = [
    { id: uid(), date: today, minutes: 50, subject: "Penalaran Umum", note: "20 soal silogisme & logika" },
    { id: uid(), date: inDays(-1, 20, 0).slice(0, 10), minutes: 45, subject: "Pengetahuan Kuantitatif", note: "Latihan fungsi & peluang" },
  ];

  const tryouts: TryoutScore[] = [
    { id: uid(), date: inDays(-21, 9, 0).slice(0, 10), title: "Tryout #1", score: 540, target: 650, note: "Masih lemah di PK" },
    { id: uid(), date: inDays(-14, 9, 0).slice(0, 10), title: "Tryout #2", score: 575, target: 650, note: "PU mulai stabil" },
    { id: uid(), date: inDays(-7, 9, 0).slice(0, 10), title: "Tryout #3", score: 605, target: 650, note: "Target bulan depan 630+" },
  ];

  const notes: QuickNote[] = [
    { id: uid(), title: "Rumus cepat peluang SNBT", content: "Ingat bedakan permutasi (urutan penting) dan kombinasi (urutan bebas).", tag: "Materi", pinned: true, createdAt: new Date().toISOString() },
    { id: uid(), title: "Ide fitur portofolio GitHub", content: "Tambah screenshot dashboard & badge tech stack di README.", tag: "Ide", pinned: false, createdAt: new Date().toISOString() },
  ];

  const budgets: Record<string, number> = {
    "Makan/Jajan": 600000,
    Transport: 250000,
    Hobi: 200000,
  };

  const friends: FriendProfile[] = [
    {
      id: uid(),
      username: "raka.dev",
      displayName: "Raka Pratama",
      statusText: "Lagi ngebut tryout SNBT + Push day",
      status: "accepted",
      shareStats: true,
      shareWorkout: true,
      shareSnbt: true,
      shareTasks: true,
      stats: { streak: 12, monthlyWorkouts: 14, monthlySnbtDays: 18, monthlyStudyMinutes: 940, tasksDone: 11, latestTryout: 635 },
    },
    {
      id: uid(),
      username: "nadia.study",
      displayName: "Nadia Putri",
      statusText: "Fokus Literasi B.Ing 50 menit",
      status: "accepted",
      shareStats: true,
      shareWorkout: false,
      shareSnbt: true,
      shareTasks: true,
      stats: { streak: 8, monthlyWorkouts: 6, monthlySnbtDays: 21, monthlyStudyMinutes: 1280, tasksDone: 15, latestTryout: 660 },
    },
    {
      id: uid(),
      username: "bagas.fit",
      displayName: "Bagas Aditya",
      statusText: "Mode privat bulan ini",
      status: "pending",
      shareStats: false,
      shareWorkout: false,
      shareSnbt: false,
      shareTasks: false,
      stats: { streak: 5, monthlyWorkouts: 16, monthlySnbtDays: 4, monthlyStudyMinutes: 180, tasksDone: 6 },
    },
  ];

  const set = (k: string, v: unknown) => localStorage.setItem(`nadi:${k}`, JSON.stringify(v));
  set("logs", logs);
  set("tasks", tasks);
  set("tx", transactions);
  set("budgets", budgets);
  set("routines", routines);
  set("goals", goals);
  set("programs", programs);
  set("workouts", []);
  set("events", events);
  set("study", study);
  set("tryouts", tryouts);
  set("notes", notes);
  set("friends", friends);
}
