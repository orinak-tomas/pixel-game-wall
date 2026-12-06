import { q } from "@/lib/db";
import { GAME_CSP, withCspMeta } from "@/lib/gameHtml";

export const dynamic = "force-dynamic";

/** Serves the live version of a game, for the sandboxed iframe on the play page. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return new Response("Not found", { status: 404 });
  const rows = await q<{ html: string }>(
    `update plots p set plays = plays + 1 from versions v
      where p.id = $1 and v.id = p.live_version_id and not p.hidden
      returning v.html`,
    [id],
  );
  if (!rows[0]) return new Response("This game is not available.", { status: 404 });
  return new Response(withCspMeta(rows[0].html), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      // The sandbox directive gives the document an opaque origin even if opened directly.
      "Content-Security-Policy": `${GAME_CSP}; sandbox allow-scripts`,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
    },
  });
}
