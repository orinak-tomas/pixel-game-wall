/** Fixed game categories, so the games list can filter by them. */
export const CATEGORIES = [
  "Arcade",
  "Action",
  "Puzzle",
  "Platformer",
  "Shooter",
  "Racing",
  "Sports",
  "Strategy",
  "Casual",
  "Word",
  "Music",
  "Educational",
  "Retro",
  "Idle",
] as const;

export const MAX_CATEGORIES = 3;
export const MAX_DESCRIPTION = 500;
export const MAX_LOGO_BYTES = 100_000;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

/** SQL fragment: average stars and count for plot alias p. */
export const RATING_COLS = `
  (select round(avg(r.stars)::numeric, 1)::float from ratings r where r.plot_id = p.id) as rating_avg,
  (select count(*)::int from ratings r where r.plot_id = p.id) as rating_count`;

export function logoUrl(id: number, updatedAt: string | Date | null): string | null {
  if (!updatedAt) return null;
  return `/logo/${id}?v=${new Date(updatedAt).getTime()}`;
}
