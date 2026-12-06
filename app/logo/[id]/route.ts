import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Serves a game's logo image. The ?v= query changes when the logo changes, so it can be cached. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return new Response("Not found", { status: 404 });
  const rows = await q<{ logo: string | null }>("select logo from plots where id = $1 and not hidden", [id]);
  const m = rows[0]?.logo ? /^data:([a-z/]+);base64,(.+)$/.exec(rows[0].logo) : null;
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), {
    headers: {
      "Content-Type": m[1],
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
