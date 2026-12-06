import Link from "next/link";
import { notFound } from "next/navigation";
import { q } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { logoUrl, RATING_COLS } from "@/lib/gameMeta";
import GameLogo from "../../components/GameLogo";
import ReportButton from "./ReportButton";
import RateGame from "./RateGame";

type Row = {
  id: number;
  owner_id: number;
  title: string;
  color: string;
  description: string;
  categories: string[];
  logo_updated_at: string | null;
  owner: string;
  version_no: number | null;
  hidden: boolean;
  plays: number;
  rating_avg: number | null;
  rating_count: number;
};

export default async function PlayPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const rows = await q<Row>(
    `select p.id, p.owner_id, p.title, p.color, p.description, p.categories, p.logo_updated_at,
            u.display_name as owner, v.version_no, p.hidden, p.plays, ${RATING_COLS}
       from plots p join users u on u.id = p.owner_id left join versions v on v.id = p.live_version_id
      where p.id = $1`,
    [id],
  );
  const g = rows[0];
  if (!g) notFound();
  const user = await getUser();
  const available = !g.hidden && g.version_no !== null;
  const mine = user
    ? (await q<{ stars: number }>("select stars from ratings where plot_id = $1 and user_id = $2", [g.id, user.id]))[0]?.stars ?? null
    : null;
  const isOwner = user?.id === g.owner_id;
  return (
    <main>
      <div className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
        {!g.hidden && <GameLogo src={logoUrl(g.id, g.logo_updated_at)} title={g.title} color={g.color} size={64} />}
        <div style={{ minWidth: 0 }}>
          <h1 style={{ marginBottom: 4 }}>{g.title}</h1>
          <p className="small muted" style={{ margin: 0 }}>
            by {g.owner}
            {g.version_no !== null && ` · version ${g.version_no}`} · {g.plays} plays
            {isOwner && (
              <>
                {" · "}
                <a href={`/plot/${g.id}/edit`}>edit</a>
              </>
            )}
          </p>
          {!g.hidden && g.categories.length > 0 && (
            <div className="tags">
              {g.categories.map((c) => (
                <Link key={c} href={`/games?cat=${encodeURIComponent(c)}`} className="tag">{c}</Link>
              ))}
            </div>
          )}
        </div>
      </div>
      {!g.hidden && g.description && <p className="description">{g.description}</p>}
      {available && (
        <RateGame
          plotId={g.id}
          avg={g.rating_avg}
          count={g.rating_count}
          mine={mine}
          canRate={!!user && !isOwner}
          reason={!user ? "Sign in to rate this game." : undefined}
        />
      )}
      {available ? (
        <iframe className="game-frame" src={`/game/${g.id}`} sandbox="allow-scripts" title={g.title} allow="fullscreen" style={{ marginTop: 12 }} />
      ) : (
        <div className="panel" style={{ marginTop: 12 }}>{g.hidden ? "This game was taken down." : "This game is still being built."}</div>
      )}
      <div className="row" style={{ marginTop: 12 }}>
        <a href="/" className="btn secondary">Back to the wall</a>
        {available && <ReportButton plotId={g.id} />}
      </div>
    </main>
  );
}
