import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string; // salt:hash
  createdAt: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");

function readUsers(): StoredUser[] {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];
    const raw = fs.readFileSync(USERS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredUser[]) : [];
  } catch {
    return [];
  }
}

function writeUsers(users: StoredUser[]) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf8");
}

function hashPassword(password: string, salt?: string) {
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

export function findUserByEmailOrName(identifier: string): StoredUser | undefined {
  const q = identifier.trim().toLowerCase();
  if (!q) return undefined;
  return readUsers().find((u) => u.email.toLowerCase() === q || u.name.toLowerCase() === q);
}

export function createUser(name: string, email: string, password: string): { ok: true; user: StoredUser } | { ok: false; error: string } {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const users = readUsers();

  if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    return { ok: false, error: "Email sudah terdaftar. Silakan masuk." };
  }

  const user: StoredUser = {
    id: crypto.randomUUID(),
    name: cleanName,
    email: cleanEmail,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  writeUsers(users);
  return { ok: true, user };
}
