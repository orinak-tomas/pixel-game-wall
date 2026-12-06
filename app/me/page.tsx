import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { q } from "@/lib/db";

export default async function MyPlots() {
  const user = await getUser();
  if (!user) redirect("/login");
  const plots = await q<{ id: number; title: string; color: string; w: number; h: number; x: number; y: number; version_no: number | null; plays: number; hidden: boolean }>(
    `select p.id, p.title, p.color, p.w, p.h, p.x, p.y, v.version_no, p.plays, p.hidden
       from plots p left join versions v on v.id = p.live_version_id
      where p.owner_id = $1 order by p.id desc`,
    [user.id],
  );
  return (
    <main>
      <h1>My plots</h1>
      {plots.length === 0 ? (
        <p className="muted">
          No plots yet. Go to the <Link href="/">wall</Link>, press “Pick pixels” and buy some.
        </p>
      ) : (
        <table>
          <thead>
            <tr><th>Game</th><th>Plot</th><th>Live version</th><th>Plays</th><th /></tr>
          </thead>
          <tbody>
            {plots.map((p) => (
              <tr key={p.id}>
                <td><span className="swatch" style={{ background: p.color }} />{p.title}{p.hidden && <span className="error"> (taken down)</span>}</td>
                <td>{p.w}×{p.h} at ({p.x}, {p.y})</td>
                <td>{p.version_no ? `v${p.version_no}` : "not published"}</td>
                <td>{p.plays}</td>
                <td>
                  <Link href={`/plot/${p.id}/edit`}>Edit</Link>
                  {p.version_no && <> · <Link href={`/play/${p.id}`}>Play</Link></>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
