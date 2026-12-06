import { notFound } from "next/navigation";
import { q } from "@/lib/db";
import { getUser } from "@/lib/auth";
import ReportButton from "./ReportButton";

export default async function PlayPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const rows = await q<{ id: number; owner_id: number; title: string; owner: string; version_no: number | null; hidden: boolean; plays: number }>(
    `select p.id, p.owner_id, p.title, u.display_name as owner, v.version_no, p.hidden, p.plays
       from plots p join users u on u.id = p.owner_id left join versions v on v.id = p.live_version_id
      where p.id = $1`,
    [id],
  );
  const g = rows[0];
  if (!g) notFound();
  const user = await getUser();
  const available = !g.hidden && g.version_no !== null;
  return (
    <main>
      <h1 style={{ marginBottom: 4 }}>{g.title}</h1>
      <p className="small muted" style={{ marginTop: 0 }}>
        by {g.owner}
        {g.version_no !== null && ` · version ${g.version_no}`} · {g.plays} plays
        {user?.id === g.owner_id && (
          <>
            {" · "}
            <a href={`/plot/${g.id}/edit`}>edit</a>
          </>
        )}
      </p>
      {available ? (
        <iframe className="game-frame" src={`/game/${g.id}`} sandbox="allow-scripts" title={g.title} allow="fullscreen" />
      ) : (
        <div className="panel">{g.hidden ? "This game was taken down." : "This game is still being built."}</div>
      )}
      <div className="row" style={{ marginTop: 12 }}>
        <a href="/" className="btn secondary">Back to the wall</a>
        {available && <ReportButton plotId={g.id} />}
      </div>
    </main>
  );
}
