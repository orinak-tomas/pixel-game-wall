import { z } from "zod";
import { q } from "@/lib/db";
import { handle, HttpError, intParam, json, requireUser } from "@/lib/http";
import { getOwnedPlot } from "@/lib/plots";

const Body = z.object({ versionId: z.number().int() });

/** Make an earlier version live again, and continue editing from it. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const plot = await getOwnedPlot(intParam((await ctx.params).id), user);
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "Pick a version.");
  const v = await q<{ id: number; version_no: number; html: string }>(
    "select id, version_no, html from versions where id = $1 and plot_id = $2",
    [parsed.data.versionId, plot.id],
  );
  if (!v[0]) throw new HttpError(404, "Version not found.");
  await q("update plots set live_version_id = $1 where id = $2", [v[0].id, plot.id]);
  await q("insert into draft_messages (plot_id, role, content, html) values ($1, 'system', $2, $3)", [
    plot.id,
    `Rolled back to version ${v[0].version_no}. Editing continues from it.`,
    v[0].html,
  ]);
  return json({ ok: true });
});
