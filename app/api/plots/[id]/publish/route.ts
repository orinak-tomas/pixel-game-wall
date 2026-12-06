import { q, tx } from "@/lib/db";
import { handle, HttpError, intParam, json, requireUser } from "@/lib/http";
import { currentDraftHtml, getOwnedPlot } from "@/lib/plots";
import { staticProblems } from "@/lib/gameHtml";
import { AiError, moderateGame } from "@/lib/ai";

export const maxDuration = 120;

/** Publish the current draft as version n+1 after the safety checks. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const plot = await getOwnedPlot(intParam((await ctx.params).id), user);
  if (plot.hidden) throw new HttpError(403, "This game was taken down by a moderator.");
  const html = await currentDraftHtml(plot);
  if (!html) throw new HttpError(400, "Create a game with the AI first.");

  const problems = staticProblems(html);
  if (problems.length) throw new HttpError(422, `Can't publish: the game ${problems.join(", ")}. Ask the AI to remove that.`);

  let blocked: string | null;
  try {
    blocked = await moderateGame(user.id, plot.id, plot.title, html);
  } catch (err) {
    if (err instanceof AiError) throw new HttpError(503, err.message);
    throw err;
  }
  if (blocked) throw new HttpError(422, `The safety check blocked this version: ${blocked}`);

  const last = await q<{ summary: string }>(
    "select content as summary from draft_messages where plot_id = $1 and role = 'assistant' order by id desc limit 1",
    [plot.id],
  );
  const version = await tx(async (c) => {
    const n = await c.query<{ n: number }>("select coalesce(max(version_no), 0) + 1 as n from versions where plot_id = $1", [plot.id]);
    const v = await c.query<{ id: number; version_no: number }>(
      "insert into versions (plot_id, version_no, html, summary) values ($1, $2, $3, $4) returning id, version_no",
      [plot.id, n.rows[0].n, html, last[0]?.summary ?? ""],
    );
    await c.query("update plots set live_version_id = $1 where id = $2", [v.rows[0].id, plot.id]);
    return v.rows[0];
  });
  return json({ version_no: version.version_no });
});
