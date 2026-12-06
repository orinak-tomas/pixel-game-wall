import { z } from "zod";
import { q } from "@/lib/db";
import { handle, HttpError, intParam, json, requireAdmin } from "@/lib/http";

const Body = z.object({ hidden: z.boolean() });

/** Take a game down (or restore it). The owner keeps the pixels. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireAdmin();
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "Bad request");
  const id = intParam((await ctx.params).id);
  await q("update plots set hidden = $1 where id = $2", [parsed.data.hidden, id]);
  if (parsed.data.hidden) await q("update reports set resolved = true where plot_id = $1", [id]);
  return json({ ok: true });
});
