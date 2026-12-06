import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { q } from "./db";
import { isAdminEmail } from "./config";

const COOKIE = "pgw_session";
const SESSION_DAYS = 30;

export type User = {
  id: number;
  email: string;
  display_name: string;
  balance_units: number;
  is_admin: boolean;
};

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}

export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function startSession(userId: number) {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await q("insert into sessions (token, user_id, expires_at) values ($1, $2, $3)", [token, userId, expires]);
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await q("delete from sessions where token = $1", [token]);
  jar.delete(COOKIE);
}

export async function getUser(): Promise<User | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const rows = await q<Omit<User, "is_admin">>(
    `select u.id, u.email, u.display_name, u.balance_units
       from sessions s join users u on u.id = s.user_id
      where s.token = $1 and s.expires_at > now()`,
    [token],
  );
  const u = rows[0];
  if (!u) return null;
  return { ...u, is_admin: isAdminEmail(u.email) };
}
