import Link from "next/link";
import { getUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { getRecentPlots, getWallStats, timeAgo } from "@/lib/stats";
import { PACKAGES } from "@/lib/config";
import Wall from "./components/Wall";

function fmt(n: number) {
  return n.toLocaleString("en-US");
}

export default async function Home() {
  const user = await getUser();
  const mine = user ? await q<{ id: number }>("select id from plots where owner_id = $1", [user.id]) : [];
  const [stats, recent] = await Promise.all([getWallStats(), getRecentPlots(6)]);
  const pct = (stats.pixelsClaimed / stats.totalPixels) * 100;
  const pctText = pct === 0 ? "0" : pct < 1 ? pct.toFixed(2) : pct.toFixed(1);
  const free = stats.totalPixels - stats.pixelsClaimed;
  const fullHero = !user || mine.length === 0;

  const meter = (
    <div className="claim-meter">
      <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
        <span><b>{fmt(stats.pixelsClaimed)}</b> <span className="muted">of {fmt(stats.totalPixels)} pixels claimed</span></span>
        <span className="muted small">{pctText}%</span>
      </div>
      <div className="meter" role="progressbar" aria-valuenow={Number(pctText)} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <div className="small muted" style={{ marginTop: 6 }}>
        {pct < 5
          ? `Early days: ${fmt(free)} pixels are still free, including the spots in the centre. Every pixel can only be owned once.`
          : `${fmt(free)} pixels left. Every pixel can only be owned once.`}
      </div>
    </div>
  );

  return (
    <main className="wide home">
      {fullHero ? (
        <section className="hero">
          <div className="hero-text">
            <span className="eyebrow">1,000,000 pixels · 1 € each · games built by AI</span>
            <h1 className="hero-title">
              Own a piece of the wall.
              <br />
              <span className="grad">AI turns it into your game.</span>
            </h1>
            <p className="lead">
              Pick your pixels, describe the game you have in mind, and AI builds it in a couple of minutes. It goes live right here on
              the wall for every visitor to play. Your pixels stay yours, and you can keep improving the game whenever you like.
            </p>
            <div className="row hero-ctas">
              <Link href="#wall" className="btn btn-lg">Claim your pixels →</Link>
              <Link href="/games" className="btn btn-lg secondary">Play the games</Link>
            </div>
            <ul className="trust">
              <li>Plots from a single pixel</li>
              <li>Secure card payment by Stripe</li>
              <li>No subscription</li>
            </ul>
          </div>
          <div className="hero-side panel glow">
            {meter}
            <div className="stat-row">
              <div><b>{fmt(stats.liveGames)}</b><span>games live</span></div>
              <div><b>{fmt(stats.creators)}</b><span>{stats.creators === 1 ? "creator" : "creators"}</span></div>
              <div><b>{fmt(stats.plays)}</b><span>plays</span></div>
            </div>
            {stats.creators < 10 && (
              <p className="small" style={{ margin: "12px 0 0" }}>
                🚀 You can be one of the first {stats.creators === 0 ? "" : "10 "}creators on the wall.
              </p>
            )}
          </div>
        </section>
      ) : (
        <section className="panel compact-stats">{meter}</section>
      )}

      {fullHero && (
        <section className="steps">
          <div className="step">
            <span className="step-no">1</span>
            <h3>Pick your pixels</h3>
            <p className="muted small">Drag over free space on the wall. You see the size and price live. 1 pixel = 1 credit = 1 €.</p>
          </div>
          <div className="step">
            <span className="step-no">2</span>
            <h3>Describe your game</h3>
            <p className="muted small">Tell the AI what to build: a racer, a puzzle, a tiny shooter. Ask for changes until you like it.</p>
          </div>
          <div className="step">
            <span className="step-no">3</span>
            <h3>Publish and share</h3>
            <p className="muted small">Your game goes live in your plot. Visitors play it and rate it, and you can ship new versions any time.</p>
          </div>
        </section>
      )}

      <section id="wall" className="wall-section">
        <div className="row wall-head">
          <h2 style={{ margin: 0 }}>The wall</h2>
          <span className="legend"><i className="lg-free" /> free</span>
          <span className="legend"><i className="lg-live" /> live game</span>
          <span className="legend"><i className="lg-build" /> being built</span>
          {mine.length > 0 && <span className="legend"><i className="lg-mine" /> yours</span>}
        </div>
        <Wall userId={user?.id ?? null} balanceUnits={user?.balance_units ?? 0} myPlotIds={mine.map((m) => m.id)} packages={[...PACKAGES]} />
      </section>

      <section className="below">
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>Recently claimed</h2>
          {recent.length === 0 ? (
            <p className="muted small">Nobody has claimed a plot yet. The first one could be yours.</p>
          ) : (
            <ul className="activity">
              {recent.map((r) => (
                <li key={r.id}>
                  <span>
                    <b>{r.owner}</b> claimed {r.w * r.h} pixel{r.w * r.h === 1 ? "" : "s"}
                    {r.live ? <> for <Link href={`/play/${r.id}`}>{r.title}</Link></> : <span className="muted"> (game in progress)</span>}
                  </span>
                  <span className="muted small">{timeAgo(r.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>Why own pixels here?</h2>
          <ul className="benefits">
            <li><b>No coding needed.</b> You describe it, AI writes the game.</li>
            <li><b>It&apos;s yours.</b> Your name is on the plot, and nobody else can buy those pixels.</li>
            <li><b>Real players.</b> Everyone who visits the wall can find, play and rate your game.</li>
            <li><b>Free AI turns included.</b> Every plot comes with 3 free AI turns per pixel (up to 100). Leftover credits buy more (3 per credit).</li>
          </ul>
        </div>
      </section>

      <section className="faq">
        <h2>Questions</h2>
        <details>
          <summary>How much does it cost?</summary>
          <p className="muted">1 pixel costs 1 credit, and 1 credit costs 1 €. Credits come in packs from {PACKAGES[0]} € or any amount you choose, and bigger buys get bonus credits (10 € gives 11 credits, 50 € gives 60). A 5 × 5 plot is 25 €. Every plot includes 3 free AI turns per pixel, up to 100, so your first game costs nothing extra. Credits you don&apos;t spend on pixels pay for more AI turns: 1 credit = 3 turns.</p>
        </details>
        <details>
          <summary>How small can my plot be?</summary>
          <p className="muted">One single pixel. Bigger plots are easier to spot and click on the wall, and they show your game&apos;s title once visitors zoom in. Every game is also listed on the <Link href="/games">games page</Link>.</p>
        </details>
        <details>
          <summary>What if I don&apos;t like what the AI made?</summary>
          <p className="muted">Tell it what to change, as many times as you have turns for. Your plot&apos;s free turns are used first. Nothing goes live until you press publish, and you can roll back to an older version.</p>
        </details>
        <details>
          <summary>Can I get my money back?</summary>
          <p className="muted">Credits are used only on this site and can&apos;t be refunded or cashed out, so buy the pack that fits what you plan to build.</p>
        </details>
      </section>
    </main>
  );
}
