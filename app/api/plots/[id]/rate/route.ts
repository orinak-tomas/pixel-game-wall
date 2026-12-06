import { z } from "zod";
import { q } from "@/lib/db";
import { handle, HttpError, intParam, json, requireUser } from "@/lib/http";
import { getPlot } from "@/lib/plots";

const Body = z.object({ stars: z.number().int().min(1).max(5) });

/** Rate a game 1-5 stars. Rating again replaces your earlier rating. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const plot = await getPlot(intParam((await ctx.params).id));
  if (!plot || plot.hidden || !plot.live_version_id) throw new HttpError(404, "This game is not available.");
  if (plot.owner_id === user.id) throw new HttpError(403, "You can't rate your own game.");
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "Pick 1 to 5 stars.");
  await q(
    `insert into ratings (plot_id, user_id, stars) values ($1, $2, $3)
     on conflict (plot_id, user_id) do update set stars = excluded.stars, updated_at = now()`,
    [plot.id, user.id, parsed.data.stars],
  );
  const agg = await q<{ avg: number | null; count: number }>(
    "select round(avg(stars)::numeric, 1)::float as avg, count(*)::int as count from ratings where plot_id = $1",
    [plot.id],
  );
  return json({ mine: parsed.data.stars, avg: agg[0].avg, count: agg[0].count });
});
