import { z } from "zod";
import { q } from "@/lib/db";
import { startSession, verifyPassword } from "@/lib/auth";
import { handle, HttpError, json } from "@/lib/http";

const Body = z.object({ email: z.string().trim().toLowerCase(), password: z.string() });

export const POST = handle(async (req: Request) => {
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "Enter your email and password.");
  const rows = await q<{ id: number; password_hash: string }>("select id, password_hash from users where email = $1", [
    parsed.data.email,
  ]);
  const u = rows[0];
  if (!u || !(await verifyPassword(parsed.data.password, u.password_hash))) throw new HttpError(401, "Wrong email or password.");
  await startSession(u.id);
  return json({ ok: true });
});
