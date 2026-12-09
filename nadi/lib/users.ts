import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string; // salt:hash atau "google-oauth"
  picture?: string;
  verified?: boolean;
  createdAt: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");

function readLocalUsers(): StoredUser[] {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];
    const raw = fs.readFileSync(USERS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredUser[]) : [];
  } catch {
    return [];
  }
}

function writeLocalUsers(users: StoredUser[]) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf8");
  } catch {
    /* abaikan jika filesystem read-only */
  }
}

export function hashPassword(password: string, salt?: string) {
  const s = salt || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, s, 64).toString("hex");
  return `${s}:${derived}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(derived, "hex"));
}

async function ensureAppProfile(name: string, email: string, picture = "") {
  const admin = createSupabaseAdmin();
  if (!admin || !email) return;
  const cleanEmail = email.trim().toLowerCase();
  const { data: existing } = await admin
    .from("app_profiles")
    .select("email")
    .eq("email", cleanEmail)
    .maybeSingle();

  if (!existing) {
    const base = (cleanEmail.split("@")[0] || name || "user")
      .toLowerCase()
      .replace(/[^a-z0-9._]/g, "");
    const suffix = crypto.randomBytes(2).toString("hex");
    await admin.from("app_profiles").insert({
      email: cleanEmail,
      username: `${base || "nadi"}.${suffix}`,
      display_name: name || cleanEmail.split("@")[0],
      picture,
    });
  }
}

export async function findUserByEmailOrName(identifier: string): Promise<StoredUser | undefined> {
  const q = identifier.trim().toLowerCase();
  if (!q) return undefined;

  const admin = createSupabaseAdmin();
  if (admin) {
    const { data } = await admin
      .from("app_users")
      .select("*")
      .or(`email.eq.${q},name.ilike.${q}`)
      .limit(1)
      .maybeSingle();

    if (data) {
      return {
        id: data.id as string,
        name: data.name as string,
        email: data.email as string,
        passwordHash: data.password_hash as string,
        picture: (data.picture as string) || "",
        verified: Boolean(data.verified),
        createdAt: data.created_at as string,
      };
    }
  }

  return readLocalUsers().find((u) => u.email.toLowerCase() === q || u.name.toLowerCase() === q);
}

export async function createUser(
  name: string,
  email: string,
  passwordHashOrRaw: string,
  opts?: { isHashed?: boolean; verified?: boolean },
): Promise<{ ok: true; user: StoredUser } | { ok: false; error: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const passwordHash = opts?.isHashed ? passwordHashOrRaw : hashPassword(passwordHashOrRaw);
  const verified = opts?.verified ?? false;

  const admin = createSupabaseAdmin();
  if (admin) {
    const { data: existing } = await admin
      .from("app_users")
      .select("*")
      .eq("email", cleanEmail)
      .maybeSingle();

    if (existing) {
      if (!existing.verified && verified) {
        const { data: updated } = await admin
          .from("app_users")
          .update({ name: cleanName, password_hash: passwordHash, verified: true })
          .eq("email", cleanEmail)
          .select("*")
          .single();
        await ensureAppProfile(cleanName, cleanEmail);
        return {
          ok: true,
          user: {
            id: updated.id,
            name: updated.name,
            email: updated.email,
            passwordHash: updated.password_hash,
            verified: updated.verified,
            createdAt: updated.created_at,
          },
        };
      }
      return { ok: false, error: "Email sudah terdaftar. Silakan masuk." };
    }

    const { data: inserted, error } = await admin
      .from("app_users")
      .insert({ name: cleanName, email: cleanEmail, password_hash: passwordHash, verified })
      .select("*")
      .single();

    if (error || !inserted) {
      return { ok: false, error: error?.message || "Gagal menyimpan akun." };
    }
    if (verified) await ensureAppProfile(cleanName, cleanEmail);
    return {
      ok: true,
      user: {
        id: inserted.id,
        name: inserted.name,
        email: inserted.email,
        passwordHash: inserted.password_hash,
        verified: inserted.verified,
        createdAt: inserted.created_at,
      },
    };
  }

  const users = readLocalUsers();
  const existing = users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (existing) {
    if (!existing.verified && verified) {
      existing.verified = true;
      existing.name = cleanName;
      existing.passwordHash = passwordHash;
      writeLocalUsers(users);
      return { ok: true, user: existing };
    }
    return { ok: false, error: "Email sudah terdaftar. Silakan masuk." };
  }

  const user: StoredUser = {
    id: crypto.randomUUID(),
    name: cleanName,
    email: cleanEmail,
    passwordHash,
    verified,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  writeLocalUsers(users);
  return { ok: true, user };
}

export async function upsertGoogleUser(name: string, email: string, picture?: string): Promise<StoredUser> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name || cleanEmail.split("@")[0];

  const admin = createSupabaseAdmin();
  if (admin && cleanEmail) {
    const { data: existing } = await admin
      .from("app_users")
      .select("*")
      .eq("email", cleanEmail)
      .maybeSingle();

    if (existing) {
      await admin
        .from("app_users")
        .update({ name: cleanName || existing.name, picture: picture || existing.picture, verified: true })
        .eq("email", cleanEmail);
      await ensureAppProfile(cleanName || existing.name, cleanEmail, picture || existing.picture);
      return {
        id: existing.id,
        name: cleanName || existing.name,
        email: cleanEmail,
        passwordHash: existing.password_hash,
        picture: picture || existing.picture,
        verified: true,
        createdAt: existing.created_at,
      };
    }

    const { data: inserted } = await admin
      .from("app_users")
      .insert({
        name: cleanName,
        email: cleanEmail,
        password_hash: "google-oauth",
        picture: picture || "",
        verified: true,
      })
      .select("*")
      .single();

    await ensureAppProfile(cleanName, cleanEmail, picture || "");
    if (inserted) {
      return {
        id: inserted.id,
        name: inserted.name,
        email: inserted.email,
        passwordHash: inserted.password_hash,
        picture: inserted.picture,
        verified: true,
        createdAt: inserted.created_at,
      };
    }
  }

  const users = readLocalUsers();
  const existing = users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (existing) {
    existing.name = cleanName || existing.name;
    existing.picture = picture || existing.picture;
    existing.verified = true;
    writeLocalUsers(users);
    return existing;
  }
  const user: StoredUser = {
    id: crypto.randomUUID(),
    name: cleanName,
    email: cleanEmail,
    passwordHash: "google-oauth",
    picture: picture || "",
    verified: true,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  writeLocalUsers(users);
  return user;
}
