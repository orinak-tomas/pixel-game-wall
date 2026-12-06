import { z } from "zod";
import { q } from "@/lib/db";
import { handle, HttpError, intParam, json, requireUser } from "@/lib/http";
import { getOwnedPlot } from "@/lib/plots";
import { CATEGORIES, MAX_CATEGORIES, MAX_DESCRIPTION } from "@/lib/gameMeta";

const Body = z.object({
  title: z.string().trim().min(1).max(60).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  description: z.string().trim().max(MAX_DESCRIPTION).optional(),
  categories: z.array(z.enum(CATEGORIES)).max(MAX_CATEGORIES).optional(),
});

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const plot = await getOwnedPlot(intParam((await ctx.params).id), user);
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success)
    throw new HttpError(
      400,
      `Title must be 1-60 characters, description at most ${MAX_DESCRIPTION}, at most ${MAX_CATEGORIES} categories, colour like #33aaff.`,
    );
  const d = parsed.data;
  await q(
    `update plots set title = coalesce($1, title), color = coalesce($2, color),
            description = coalesce($3, description), categories = coalesce($4::text[], categories)
      where id = $5`,
    [d.title ?? null, d.color ?? null, d.description ?? null, d.categories ? [...new Set(d.categories)] : null, plot.id],
  );
  return json({ ok: true });
});
