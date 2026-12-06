import { NextResponse } from "next/server";
import { getUser, type User } from "./auth";
import { InsufficientCredits } from "./credits";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export async function requireUser(): Promise<User> {
  const u = await getUser();
  if (!u) throw new HttpError(401, "Please sign in first.");
  return u;
}

export async function requireAdmin(): Promise<User> {
  const u = await requireUser();
  if (!u.is_admin) throw new HttpError(403, "Admins only.");
  return u;
}

/** Wraps a route handler so thrown HttpErrors become JSON error responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      if (err instanceof InsufficientCredits) return json({ error: "Not enough credits. Buy a credit package first." }, 402);
      console.error(err);
      return json({ error: "Something went wrong." }, 500);
    }
  };
}

export function intParam(v: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(404, "Not found");
  return n;
}
