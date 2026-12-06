import { q } from "@/lib/db";
import { handle, intParam, json, requireAdmin } from "@/lib/http";

/** Dismiss a report without taking the game down. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireAdmin();
  await q("update reports set resolved = true where id = $1", [intParam((await ctx.params).id)]);
  return json({ ok: true });
});
