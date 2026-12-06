import { q } from "./db";
import { WALL_SIZE } from "./config";

export type WallStats = {
  pixelsClaimed: number;
  totalPixels: number;
  liveGames: number;
  creators: number;
  plays: number;
};

export type RecentPlot = { id: number; title: string; owner: string; w: number; h: number; live: boolean; created_at: string };

/** Real numbers straight from the database. Nothing here is rounded up or invented. */
export async function getWallStats(): Promise<WallStats> {
  const [r] = await q<{ pixels: string; live: string; creators: string; plays: string }>(
    `select coalesce(sum(w * h), 0) as pixels,
            count(*) filter (where live_version_id is not null and not hidden) as live,
            count(distinct owner_id) as creators,
            coalesce(sum(plays), 0) as plays
       from plots`,
  );
  return {
    pixelsClaimed: Number(r.pixels),
    totalPixels: WALL_SIZE * WALL_SIZE,
    liveGames: Number(r.live),
    creators: Number(r.creators),
    plays: Number(r.plays),
  };
}

export async function getRecentPlots(limit = 6): Promise<RecentPlot[]> {
  return q<RecentPlot>(
    `select p.id, p.title, u.display_name as owner, p.w, p.h, (p.live_version_id is not null) as live, p.created_at
       from plots p join users u on u.id = p.owner_id
      where not p.hidden order by p.id desc limit $1`,
    [limit],
  );
}

/** "3 minutes ago" style text for server-rendered activity lists. */
export function timeAgo(d: string | Date): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}
