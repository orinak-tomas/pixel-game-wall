import { z } from "zod";
import { q, tx } from "@/lib/db";
import { handle, HttpError, intParam, json, requireUser } from "@/lib/http";
import { currentDraftHtml, getOwnedPlot } from "@/lib/plots";
import { grantUnits, spendUnits } from "@/lib/credits";
import { UNITS_PER_TURN } from "@/lib/config";
import { AiError, generateGame, type ChatTurn } from "@/lib/ai";

export const maxDuration = 300;

const Body = z.object({ message: z.string().trim().min(3).max(2000) });

/** One AI turn: uses one of the plot's free turns if any are left, else 1/3 credit. Refunded if the AI fails. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const plot = await getOwnedPlot(intParam((await ctx.params).id), user);
  if (plot.hidden) throw new HttpError(403, "This game was taken down by a moderator.");
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "Describe what you want in 3-2000 characters.");
  const request = parsed.data.message;

  const usedFree = await tx(async (c) => {
    const free = await c.query(
      "update plots set free_turns_left = free_turns_left - 1 where id = $1 and free_turns_left > 0 returning free_turns_left",
      [plot.id],
    );
    if (free.rowCount) return true;
    await spendUnits(c, user.id, UNITS_PER_TURN, "ai_turn", String(plot.id));
    return false;
  });

  const history = await q<ChatTurn>(
    "select role, content from draft_messages where plot_id = $1 and role in ('user','assistant') order by id desc limit 8",
    [plot.id],
  );
  try {
    const result = await generateGame({
      userId: user.id,
      plotId: plot.id,
      title: plot.title,
      currentHtml: await currentDraftHtml(plot),
      history: history.reverse(),
      request,
    });
    await q("insert into draft_messages (plot_id, role, content) values ($1, 'user', $2)", [plot.id, request]);
    await q("insert into draft_messages (plot_id, role, content, html) values ($1, 'assistant', $2, $3)", [
      plot.id,
      result.summary,
      result.html,
    ]);
    const bal = await q<{ balance_units: number }>("select balance_units from users where id = $1", [user.id]);
    const free = await q<{ free_turns_left: number }>("select free_turns_left from plots where id = $1", [plot.id]);
    return json({ summary: result.summary, html: result.html, balance_units: bal[0].balance_units, free_turns_left: free[0].free_turns_left });
  } catch (err) {
    if (usedFree) await q("update plots set free_turns_left = free_turns_left + 1 where id = $1", [plot.id]);
    else await tx((c) => grantUnits(c, user.id, UNITS_PER_TURN, "ai_turn_refund", String(plot.id)));
    if (err instanceof AiError) throw new HttpError(502, err.message);
    throw err;
  }
});
