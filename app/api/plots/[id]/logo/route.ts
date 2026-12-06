import { z } from "zod";
import { q } from "@/lib/db";
import { handle, HttpError, intParam, json, requireUser } from "@/lib/http";
import { getOwnedPlot } from "@/lib/plots";
import { LOGO_TYPES, MAX_LOGO_BYTES } from "@/lib/gameMeta";

const Body = z.object({ dataUrl: z.string().max(Math.ceil(MAX_LOGO_BYTES * 1.4) + 100).nullable() });

// Magic bytes, so a file can't pretend to be an image (SVG is not allowed: it can carry scripts).
function sniff(buf: Buffer): string | null {
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (buf.subarray(0, 4).toString("latin1") === "GIF8") return "image/gif";
  return null;
}

/** Set (or remove, with dataUrl: null) the game's logo. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const plot = await getOwnedPlot(intParam((await ctx.params).id), user);
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, `The logo must be an image of at most ${MAX_LOGO_BYTES / 1000} KB.`);
  const { dataUrl } = parsed.data;
  if (dataUrl === null) {
    await q("update plots set logo = null, logo_updated_at = null where id = $1", [plot.id]);
    return json({ ok: true, logo: null });
  }
  const m = /^data:([a-z/]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  const buf = m ? Buffer.from(m[2], "base64") : null;
  const type = buf ? sniff(buf) : null;
  if (!m || !buf || !type || !(LOGO_TYPES as readonly string[]).includes(type))
    throw new HttpError(400, "The logo must be a PNG, JPEG, WebP or GIF image.");
  if (buf.length > MAX_LOGO_BYTES) throw new HttpError(400, `The logo must be at most ${MAX_LOGO_BYTES / 1000} KB.`);
  const rows = await q<{ t: string }>(
    "update plots set logo = $1, logo_updated_at = now() where id = $2 returning logo_updated_at as t",
    [`data:${type};base64,${buf.toString("base64")}`, plot.id],
  );
  return json({ ok: true, logo: `/logo/${plot.id}?v=${new Date(rows[0].t).getTime()}` });
});
