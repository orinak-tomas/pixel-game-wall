import { z } from "zod";
import { q } from "@/lib/db";
import { hashPassword, startSession } from "@/lib/auth";
import { handle, HttpError, json } from "@/lib/http";

const Body = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().min(2).max(40),
  password: z.string().min(8).max(200),
});

export const POST = handle(async (req: Request) => {
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "Enter a valid email, a name of 2-40 characters and a password of at least 8 characters.");
  const { email, name, password } = parsed.data;
  const exists = await q("select 1 from users where email = $1", [email]);
  if (exists.length) throw new HttpError(409, "That email already has an account. Sign in instead.");
  const rows = await q<{ id: number }>(
    "insert into users (email, display_name, password_hash) values ($1, $2, $3) returning id",
    [email, name, await hashPassword(password)],
  );
  await startSession(rows[0].id);
  return json({ ok: true });
});
