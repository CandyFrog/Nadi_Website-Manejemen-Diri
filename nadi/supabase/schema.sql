-- Skema PostgreSQL Supabase untuk Nadi (Custom Auth + Google SMTP/OAuth + Multi-user Sosial).
-- Jalankan di SQL Editor Supabase.

-- 1. Akun user (Register / Google OAuth)
create table if not exists app_users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text unique not null,
  password_hash text not null,
  picture text default '',
  verified boolean not null default false,
  created_at timestamptz default now()
);

-- 2. Penyimpanan sinkronisasi per-key per user (dipakai langsung oleh useStore)
create table if not exists app_store (
  user_email text not null,
  key text not null,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_email, key)
);

-- 3. Profil sosial & pengaturan privasi per user
create table if not exists app_profiles (
  email text primary key,
  username text unique not null,
  display_name text not null default '',
  picture text default '',
  status_text text default '',
  share_stats boolean not null default true,
  share_workout boolean not null default true,
  share_snbt boolean not null default true,
  share_tasks boolean not null default true,
  updated_at timestamptz default now()
);

-- 4. Relasi pertemanan (pending / accepted)
create table if not exists app_friendships (
  id uuid primary key default gen_random_uuid(),
  requester_email text not null,
  addressee_email text not null,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz default now(),
  unique (requester_email, addressee_email),
  check (requester_email <> addressee_email)
);

-- 5. Ringkasan stat bulanan yang dibagikan ke teman
create table if not exists app_user_stats (
  user_email text primary key,
  streak int not null default 0,
  monthly_workouts int not null default 0,
  monthly_snbt_days int not null default 0,
  monthly_study_minutes int not null default 0,
  tasks_done int not null default 0,
  latest_tryout int,
  updated_at timestamptz default now()
);

-- Kunci akses langsung dari anon/authenticated client (semua akses lewat Next.js API server dengan service_role)
alter table app_users enable row level security;
alter table app_store enable row level security;
alter table app_profiles enable row level security;
alter table app_friendships enable row level security;
alter table app_user_stats enable row level security;
