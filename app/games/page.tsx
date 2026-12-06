import Link from "next/link";
import { q } from "@/lib/db";
import { CATEGORIES, logoUrl, RATING_COLS } from "@/lib/gameMeta";
import GameLogo from "../components/GameLogo";
import Stars from "../components/Stars";

const SORTS = {
  top: { label: "Top rated", sql: "rating_avg desc nulls last, rating_count desc, p.plays desc" },
  plays: { label: "Most played", sql: "p.plays desc, p.id desc" },
  new: { label: "Newest", sql: "p.id desc" },
} as const;
type Sort = keyof typeof SORTS;

type Game = {
  id: number;
  title: string;
  color: string;
  description: string;
  categories: string[];
  logo_updated_at: string | null;
  owner: string;
  plays: number;
  version_no: number;
  rating_avg: number | null;
  rating_count: number;
};

/** A searchable list of every live game, since tiny plots are hard to click on the wall. */
export default async function Games({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; sort?: string }> }) {
  const sp = await searchParams;
  const term = (sp.q ?? "").trim();
  const cat = (CATEGORIES as readonly string[]).includes(sp.cat ?? "") ? sp.cat! : "";
  const sort: Sort = sp.sort && sp.sort in SORTS ? (sp.sort as Sort) : "plays";
  const games = await q<Game>(
    `select * from (
       select p.id, p.title, p.color, p.description, p.categories, p.logo_updated_at, u.display_name as owner, p.plays, v.version_no, ${RATING_COLS}
         from plots p join users u on u.id = p.owner_id join versions v on v.id = p.live_version_id
        where not p.hidden
          and ($1 = '' or p.title ilike '%' || $1 || '%' or u.display_name ilike '%' || $1 || '%' or p.description ilike '%' || $1 || '%')
          and ($2 = '' or $2 = any(p.categories))
     ) p order by ${SORTS[sort].sql} limit 200`,
    [term, cat],
  );
  const link = (o: { cat?: string; sort?: Sort }) => {
    const u = new URLSearchParams();
    if (term) u.set("q", term);
    const c = o.cat ?? cat;
    if (c) u.set("cat", c);
    const s = o.sort ?? sort;
    if (s !== "plays") u.set("sort", s);
    const str = u.toString();
    return `/games${str ? `?${str}` : ""}`;
  };
  return (
    <main>
      <h1>All games</h1>
      <form className="row" style={{ marginBottom: 10 }}>
        <input name="q" defaultValue={term} placeholder="Search title, description or creator" style={{ width: 320 }} />
        {cat && <input type="hidden" name="cat" value={cat} />}
        {sort !== "plays" && <input type="hidden" name="sort" value={sort} />}
        <button>Search</button>
        <span className="small muted">Sort:</span>
        {(Object.keys(SORTS) as Sort[]).map((s) => (
          <Link key={s} href={link({ sort: s })} className={`tag ${s === sort ? "on" : ""}`}>{SORTS[s].label}</Link>
        ))}
      </form>
      <div className="tags" style={{ marginBottom: 14 }}>
        <Link href={link({ cat: "" })} className={`tag ${cat === "" ? "on" : ""}`}>All</Link>
        {CATEGORIES.map((c) => (
          <Link key={c} href={link({ cat: c })} className={`tag ${c === cat ? "on" : ""}`}>{c}</Link>
        ))}
      </div>
      {games.length === 0 ? (
        <p className="muted">No games found.</p>
      ) : (
        <table>
          <tbody>
            {games.map((g) => (
              <tr key={g.id}>
                <td>
                  <div className="game-row">
                    <GameLogo src={logoUrl(g.id, g.logo_updated_at)} title={g.title} color={g.color} size={44} />
                    <div style={{ minWidth: 0 }}>
                      <Link href={`/play/${g.id}`}><b>{g.title}</b></Link> <span className="small muted">by {g.owner} · v{g.version_no}</span>
                      {g.description && (
                        <div className="small muted">{g.description.length > 140 ? g.description.slice(0, 140) + "…" : g.description}</div>
                      )}
                      {g.categories.length > 0 && (
                        <div className="tags" style={{ marginTop: 4 }}>
                          {g.categories.map((c) => (
                            <Link key={c} href={link({ cat: c })} className="tag">{c}</Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="small" style={{ whiteSpace: "nowrap" }}><Stars avg={g.rating_avg} count={g.rating_count} /></td>
                <td className="small muted" style={{ whiteSpace: "nowrap" }}>{g.plays} plays</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
