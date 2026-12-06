import { z } from "zod";
import { q } from "@/lib/db";
import { handle, HttpError, intParam, json, requireUser } from "@/lib/http";
import { getOwnedPlot } from "@/lib/plots";

const Body = z.object({
  title: z.string().trim().min(1).max(60).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const plot = await getOwnedPlot(intParam((await ctx.params).id), user);
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "Title must be 1-60 characters and colour like #33aaff.");
  await q("update plots set title = coalesce($1, title), color = coalesce($2, color) where id = $3", [
    parsed.data.title ?? null,
    parsed.data.color ?? null,
    plot.id,
  ]);
  return json({ ok: true });
});
