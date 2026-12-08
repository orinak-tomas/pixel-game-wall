import { q } from "./db";
import { HttpError } from "./http";
import type { User } from "./auth";

export type Plot = {
  id: number;
  owner_id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  color: string;
  live_version_id: number | null;
  hidden: boolean;
  plays: number;
  description: string;
  categories: string[];
  logo_updated_at: string | null;
  free_turns_left: number;
};

export async function getPlot(id: number): Promise<Plot | null> {
  const rows = await q<Plot>("select id, owner_id, x, y, w, h, title, color, live_version_id, hidden, plays, description, categories, logo_updated_at, free_turns_left from plots where id = $1", [id]);
  return rows[0] ?? null;
}

export async function getOwnedPlot(id: number, user: User): Promise<Plot> {
  const plot = await getPlot(id);
  if (!plot) throw new HttpError(404, "Plot not found.");
  if (plot.owner_id !== user.id) throw new HttpError(403, "This is not your plot.");
  return plot;
}

/** The current draft = newest editor message carrying html, else the live version. */
export async function currentDraftHtml(plot: Plot): Promise<string | null> {
  const d = await q<{ html: string }>(
    "select html from draft_messages where plot_id = $1 and html is not null order by id desc limit 1",
    [plot.id],
  );
  if (d[0]) return d[0].html;
  if (plot.live_version_id) {
    const v = await q<{ html: string }>("select html from versions where id = $1", [plot.live_version_id]);
    return v[0]?.html ?? null;
  }
  return null;
}
