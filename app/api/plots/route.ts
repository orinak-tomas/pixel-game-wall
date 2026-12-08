import { z } from "zod";
import { q, tx } from "@/lib/db";
import { handle, HttpError, json, requireUser } from "@/lib/http";
import { spendUnits } from "@/lib/credits";
import { RATING_COLS } from "@/lib/gameMeta";
import { freeTurnsForPixels, MAX_PLOT_PIXELS, UNITS_PER_PIXEL, WALL_SIZE } from "@/lib/config";

export const dynamic = "force-dynamic";

/** All visible plots, for drawing the wall. */
export const GET = handle(async () => {
  const rows = await q(
    `select p.id, p.x, p.y, p.w, p.h, p.title, p.color, p.hidden, (p.live_version_id is not null) as live, u.display_name as owner,
            p.categories, ${RATING_COLS}
       from plots p join users u on u.id = p.owner_id order by p.id`,
  );
  // Hidden plots still occupy pixels, but show no title or game.
  return json({
    plots: rows.map((r) =>
      (r as { hidden: boolean }).hidden ? { ...r, title: "Removed", color: "#333333", live: false, categories: [], rating_avg: null, rating_count: 0 } : r,
    ),
  });
});

const Body = z.object({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1),
  h: z.number().int().min(1),
});

/** Buy a rectangle of free pixels with credits. The plot comes with free AI turns. */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "Invalid plot.");
  const { x, y, w, h } = parsed.data;
  if (x + w > WALL_SIZE || y + h > WALL_SIZE) throw new HttpError(400, "The plot must stay inside the wall.");
  if (w * h > MAX_PLOT_PIXELS) throw new HttpError(400, `A plot can have at most ${MAX_PLOT_PIXELS} pixels.`);

  const id = await tx(async (c) => {
    // Serialize purchases so two buyers can never get overlapping pixels.
    await c.query("lock table plots in share row exclusive mode");
    const overlap = await c.query(
      "select 1 from plots where x < $1::int + $3::int and x + w > $1::int and y < $2::int + $4::int and y + h > $2::int limit 1",
      [x, y, w, h],
    );
    if (overlap.rowCount) throw new HttpError(409, "Some of these pixels were just taken. Pick another spot.");
    const ins = await c.query<{ id: number }>(
      "insert into plots (owner_id, x, y, w, h, free_turns_left) values ($1, $2, $3, $4, $5, $6) returning id",
      [user.id, x, y, w, h, freeTurnsForPixels(w * h)],
    );
    const plotId = ins.rows[0].id;
    await spendUnits(c, user.id, w * h * UNITS_PER_PIXEL, "plot", String(plotId));
    return plotId;
  });
  return json({ id });
});
