import { z } from "zod";
import { q } from "@/lib/db";
import { handle, HttpError, intParam, json } from "@/lib/http";
import { getPlot } from "@/lib/plots";

const Body = z.object({ reason: z.string().trim().min(3).max(1000) });

/** Anyone can report a game (EU Digital Services Act notice). */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const plot = await getPlot(intParam((await ctx.params).id));
  if (!plot) throw new HttpError(404, "Game not found.");
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "Tell us briefly what is wrong (3-1000 characters).");
  const open = await q<{ n: number }>("select count(*)::int as n from reports where plot_id = $1 and not resolved", [plot.id]);
  if (open[0].n >= 50) return json({ ok: true }); // enough open reports already
  await q("insert into reports (plot_id, reason) values ($1, $2)", [plot.id, parsed.data.reason]);
  return json({ ok: true });
});
