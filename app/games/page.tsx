import Link from "next/link";
import { q } from "@/lib/db";

/** A searchable list of every live game, since tiny plots are hard to click on the wall. */
export default async function Games({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const term = ((await searchParams).q ?? "").trim();
  const games = await q<{ id: number; title: string; color: string; owner: string; plays: number; version_no: number }>(
    `select p.id, p.title, p.color, u.display_name as owner, p.plays, v.version_no
       from plots p join users u on u.id = p.owner_id join versions v on v.id = p.live_version_id
      where not p.hidden and ($1 = '' or p.title ilike '%' || $1 || '%' or u.display_name ilike '%' || $1 || '%')
      order by p.plays desc, p.id desc limit 200`,
    [term],
  );
  return (
    <main>
      <h1>All games</h1>
      <form className="row" style={{ marginBottom: 12 }}>
        <input name="q" defaultValue={term} placeholder="Search by title or creator" style={{ width: 300 }} />
        <button>Search</button>
      </form>
      {games.length === 0 ? (
        <p className="muted">No games yet.</p>
      ) : (
        <table>
          <tbody>
            {games.map((g) => (
              <tr key={g.id}>
                <td><span className="swatch" style={{ background: g.color }} /><Link href={`/play/${g.id}`}>{g.title}</Link></td>
                <td className="muted">by {g.owner}</td>
                <td className="muted">v{g.version_no}</td>
                <td className="muted">{g.plays} plays</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
