"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";
import { creditsForEur, eurForCredits, FREE_TURNS_PER_PIXEL, freeTurnsForPixels, MAX_FREE_TURNS } from "@/lib/config";

const WALL = 1000;

type WallPlot = { id: number; x: number; y: number; w: number; h: number; title: string; color: string; live: boolean; owner: string; categories: string[]; rating_avg: number | null; rating_count: number };
type Rect = { x: number; y: number; w: number; h: number };
type View = { scale: number; ox: number; oy: number }; // screen = world * scale + offset

type Props = { userId: number | null; balanceUnits: number; myPlotIds: number[]; packages: number[] };

const PENDING_KEY = "pgw:pendingSelection";
const PRESETS = [1, 3, 5, 10];

function eur(n: number) {
  return `${n.toLocaleString("en-US")} €`;
}

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export default function Wall({ userId, balanceUnits, myPlotIds, packages }: Props) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [plots, setPlots] = useState<WallPlot[]>([]);
  const [view, setViewRaw] = useState<View>({ scale: 1, ox: 0, oy: 0 });
  const minimapRef = useRef<HTMLCanvasElement>(null);

  /** Zoom limits: from "whole wall fits" up to 60 screen px per pixel. */
  function scaleLimits() {
    const el = wrapRef.current;
    const fit = el ? Math.min(el.clientWidth, el.clientHeight) / WALL : 0.5;
    return { min: fit * 0.9, max: 60 };
  }

  /** Keep the wall on screen: the middle of the view always stays over the wall. */
  function clampView(v: View): View {
    const el = wrapRef.current;
    if (!el) return v;
    const { min, max } = scaleLimits();
    const scale = Math.min(max, Math.max(min, v.scale));
    const W = el.clientWidth;
    const H = el.clientHeight;
    const clampAxis = (o: number, size: number) => {
      const wallPx = WALL * scale;
      if (wallPx <= size) return (size - wallPx) / 2; // whole wall visible: centre it
      return Math.min(size / 2, Math.max(size / 2 - wallPx, o));
    };
    return { scale, ox: clampAxis(v.ox, W), oy: clampAxis(v.oy, H) };
  }

  function setView(next: View | ((v: View) => View)) {
    setViewRaw((cur) => clampView(typeof next === "function" ? next(cur) : next));
  }

  /** Start zoomed in on the middle of the wall so single pixels are big enough to click. */
  function startView(): View {
    const el = wrapRef.current!;
    const scale = Math.min(14, Math.max(6, el.clientWidth / 120));
    return { scale, ox: el.clientWidth / 2 - (WALL / 2) * scale, oy: el.clientHeight / 2 - (WALL / 2) * scale };
  }

  function showAll() {
    setView({ scale: 0, ox: 0, oy: 0 }); // clamps to the smallest zoom and centres the wall
  }
  const [mode, setMode] = useState<"move" | "select">("select");
  const [sel, setSel] = useState<Rect | null>(null);
  const [hover, setHover] = useState<{ plot: WallPlot; sx: number; sy: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cursor, setCursor] = useState<{ sx: number; sy: number; wx: number; wy: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ kind: "pan" | "select"; sx: number; sy: number; wx: number; wy: number; view: View; moved: boolean } | null>(null);

  useEffect(() => {
    api<{ plots: WallPlot[] }>("/api/plots").then((d) => setPlots(d.plots)).catch(() => {});
  }, []);

  // Fit the wall into the box on first render, or zoom to a selection saved before sign-in / checkout.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let saved: Rect | null = null;
    try {
      const raw = localStorage.getItem(PENDING_KEY);
      if (raw) {
        const r = JSON.parse(raw) as Rect;
        if ([r.x, r.y, r.w, r.h].every(Number.isInteger) && r.w > 0 && r.h > 0 && r.x + r.w <= WALL && r.y + r.h <= WALL) saved = r;
      }
    } catch {}
    if (saved) {
      setSel(saved);
      setMode("select");
      focusOn(saved);
    } else {
      setView(startView());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Zoom so a rectangle fills a comfortable part of the view. */
  function focusOn(r: Rect) {
    const el = wrapRef.current;
    if (!el) return;
    const scale = Math.min(24, Math.min(el.clientWidth, el.clientHeight) / (Math.max(r.w, r.h) * 4));
    setView({ scale, ox: el.clientWidth / 2 - (r.x + r.w / 2) * scale, oy: el.clientHeight / 2 - (r.y + r.h / 2) * scale });
  }

  /** The free square of size n closest to the middle of the current view. */
  function findFree(n: number): Rect | null {
    const el = wrapRef.current!;
    const c = { x: (el.clientWidth / 2 - view.ox) / view.scale, y: (el.clientHeight / 2 - view.oy) / view.scale };
    const cx = Math.round(Math.min(WALL - n, Math.max(0, c.x - n / 2)));
    const cy = Math.round(Math.min(WALL - n, Math.max(0, c.y - n / 2)));
    const step = Math.max(1, n);
    for (let ring = 0; ring <= Math.ceil(WALL / step); ring++) {
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
          const r = { x: cx + dx * step, y: cy + dy * step, w: n, h: n };
          if (r.x < 0 || r.y < 0 || r.x + n > WALL || r.y + n > WALL) continue;
          if (!plots.some((p) => overlaps(p, r))) return r;
        }
      }
    }
    return null;
  }

  function preset(n: number) {
    const r = findFree(n);
    setError("");
    if (!r) {
      setError(`No free ${n} × ${n} spot left.`);
      return;
    }
    setMode("select");
    setSel(r);
    focusOn(r);
  }

  function savePending() {
    if (sel) localStorage.setItem(PENDING_KEY, JSON.stringify(sel));
  }

  const toWorld = useCallback(
    (sx: number, sy: number) => ({ x: (sx - view.ox) / view.scale, y: (sy - view.oy) / view.scale }),
    [view],
  );

  const plotAt = useCallback(
    (wx: number, wy: number) => plots.find((p) => wx >= p.x && wx < p.x + p.w && wy >= p.y && wy < p.y + p.h) ?? null,
    [plots],
  );

  const selBlocked = sel ? plots.some((p) => overlaps(p, sel)) : false;

  // Draw.
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = wrap.clientWidth * dpr;
    canvas.height = wrap.clientHeight * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, wrap.clientWidth, wrap.clientHeight);
    ctx.save();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);
    ctx.fillStyle = "#15151d";
    ctx.fillRect(0, 0, WALL, WALL);
    // Pixel grid, always visible: every pixel when zoomed in, else every 10th or 100th pixel.
    {
      const x0 = Math.max(0, Math.floor(-view.ox / view.scale));
      const x1 = Math.min(WALL, Math.ceil((wrap.clientWidth - view.ox) / view.scale));
      const y0 = Math.max(0, Math.floor(-view.oy / view.scale));
      const y1 = Math.min(WALL, Math.ceil((wrap.clientHeight - view.oy) / view.scale));
      const drawLines = (step: number, color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1 / view.scale;
        ctx.beginPath();
        for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
        for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
        ctx.stroke();
      };
      const minor = view.scale >= 4 ? 1 : view.scale * 10 >= 4 ? 10 : 100;
      drawLines(minor, "rgba(160,150,255,0.13)");
      if (minor * 10 <= WALL) drawLines(minor * 10, "rgba(160,150,255,0.22)");
      ctx.strokeStyle = "rgba(160,150,255,0.45)";
      ctx.lineWidth = 2 / view.scale;
      ctx.strokeRect(0, 0, WALL, WALL);
    }
    for (const p of plots) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.live ? 1 : 0.45;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.globalAlpha = 1;
      if (myPlotIds.includes(p.id)) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5 / view.scale;
        ctx.strokeRect(p.x, p.y, p.w, p.h);
      }
      // Titles on plots that are big enough on screen.
      if (p.w * view.scale > 60 && p.h * view.scale > 18) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        const sx = p.x * view.scale + view.ox;
        const sy = p.y * view.scale + view.oy;
        ctx.fillRect(sx, sy, Math.min(p.w * view.scale, 220), 18);
        ctx.fillStyle = "#fff";
        ctx.font = "12px system-ui";
        ctx.fillText(p.title.slice(0, 30), sx + 4, sy + 13);
        ctx.restore();
      }
    }
    if (sel) {
      ctx.fillStyle = selBlocked ? "rgba(255,92,122,0.35)" : "rgba(62,207,142,0.35)";
      ctx.fillRect(sel.x, sel.y, sel.w, sel.h);
      ctx.strokeStyle = selBlocked ? "#ff5c7a" : "#3ecf8e";
      ctx.lineWidth = 2 / view.scale;
      ctx.strokeRect(sel.x, sel.y, sel.w, sel.h);
    }
    if (mode === "select" && cursor && !dragging) {
      const px = Math.floor(cursor.wx);
      const py = Math.floor(cursor.wy);
      if (px >= 0 && py >= 0 && px < WALL && py < WALL && !plotAt(px + 0.5, py + 0.5)) {
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(px, py, 1, 1);
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = Math.max(1 / view.scale, 0.08);
        ctx.strokeRect(px, py, 1, 1);
      }
    }
    ctx.restore();
  }, [plots, view, sel, selBlocked, myPlotIds, mode, cursor, dragging, plotAt]);

  // Minimap: the whole wall, with a frame showing where you are.
  useEffect(() => {
    const mm = minimapRef.current;
    const wrap = wrapRef.current;
    if (!mm || !wrap) return;
    const size = 140;
    const dpr = window.devicePixelRatio || 1;
    mm.width = size * dpr;
    mm.height = size * dpr;
    const ctx = mm.getContext("2d")!;
    ctx.setTransform(dpr * (size / WALL), 0, 0, dpr * (size / WALL), 0, 0);
    ctx.fillStyle = "#15151d";
    ctx.fillRect(0, 0, WALL, WALL);
    for (const p of plots) {
      ctx.fillStyle = p.color;
      // Tiny plots would vanish at this scale, so draw at least ~1 minimap pixel.
      ctx.fillRect(p.x, p.y, Math.max(p.w, 7), Math.max(p.h, 7));
    }
    if (sel) {
      ctx.fillStyle = "#3ecf8e";
      ctx.fillRect(sel.x, sel.y, Math.max(sel.w, 7), Math.max(sel.h, 7));
    }
    const vx = -view.ox / view.scale;
    const vy = -view.oy / view.scale;
    const vw = wrap.clientWidth / view.scale;
    const vh = wrap.clientHeight / view.scale;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = WALL / size * 1.5;
    ctx.strokeRect(vx, vy, vw, vh);
  }, [plots, view, sel]);

  function onMinimap(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const wx = ((e.clientX - r.left) / r.width) * WALL;
    const wy = ((e.clientY - r.top) / r.height) * WALL;
    const el = wrapRef.current!;
    const scale = Math.max(view.scale, 6);
    setView({ scale, ox: el.clientWidth / 2 - wx * scale, oy: el.clientHeight / 2 - wy * scale });
  }

  function local(e: React.PointerEvent) {
    const r = canvasRef.current!.getBoundingClientRect();
    return { sx: e.clientX - r.left, sy: e.clientY - r.top };
  }

  function onPointerDown(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture(e.pointerId);
    const { sx, sy } = local(e);
    const w = toWorld(sx, sy);
    const inside = w.x >= 0 && w.y >= 0 && w.x < WALL && w.y < WALL;
    const kind = mode === "select" && e.button === 0 && inside && !plotAt(w.x, w.y) ? "select" : "pan";
    drag.current = { kind, sx, sy, wx: w.x, wy: w.y, view, moved: false };
    if (kind === "select") {
      setSel(null);
      setDragging(true);
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    const { sx, sy } = local(e);
    const cw = toWorld(sx, sy);
    setCursor({ sx, sy, wx: cw.x, wy: cw.y });
    const d = drag.current;
    if (d) {
      if (Math.abs(sx - d.sx) + Math.abs(sy - d.sy) > 4) d.moved = true;
      if (d.kind === "pan") {
        setView({ ...d.view, ox: d.view.ox + sx - d.sx, oy: d.view.oy + sy - d.sy });
      } else {
        const w = toWorld(sx, sy);
        const x0 = Math.max(0, Math.min(Math.floor(d.wx), Math.floor(w.x)));
        const y0 = Math.max(0, Math.min(Math.floor(d.wy), Math.floor(w.y)));
        const x1 = Math.min(WALL, Math.max(Math.floor(d.wx), Math.floor(w.x)) + 1);
        const y1 = Math.min(WALL, Math.max(Math.floor(d.wy), Math.floor(w.y)) + 1);
        setSel({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      }
      setHover(null);
      return;
    }
    const w = toWorld(sx, sy);
    const p = plotAt(w.x, w.y);
    setHover(p ? { plot: p, sx, sy } : null);
  }

  function onPointerUp(e: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d || d.moved) return;
    const { sx, sy } = local(e);
    const w = toWorld(sx, sy);
    const p = plotAt(w.x, w.y);
    if (p) {
      if (p.live) router.push(`/play/${p.id}`);
      else if (myPlotIds.includes(p.id)) router.push(`/plot/${p.id}/edit`);
    } else if (mode === "select" && w.x >= 0 && w.y >= 0 && w.x < WALL && w.y < WALL) {
      setSel({ x: Math.floor(w.x), y: Math.floor(w.y), w: 1, h: 1 }); // single click = 1x1 plot
    }
  }

  // Wheel zoom needs a non-passive native listener, otherwise the page scrolls along with the zoom.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const sx = e.clientX - r.left;
      const sy = e.clientY - r.top;
      const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
      setView((v) => {
        const scale = clampView({ ...v, scale: v.scale * factor }).scale;
        const wx = (sx - v.ox) / v.scale;
        const wy = (sy - v.oy) / v.scale;
        return { scale, ox: sx - wx * scale, oy: sy - wy * scale };
      });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  function zoom(f: number) {
    const el = wrapRef.current!;
    const cx = el.clientWidth / 2;
    const cy = el.clientHeight / 2;
    const w = toWorld(cx, cy);
    const scale = clampView({ ...view, scale: view.scale * f }).scale;
    setView({ scale, ox: cx - w.x * scale, oy: cy - w.y * scale });
  }

  async function buy() {
    if (!sel) return;
    setBusy(true);
    setError("");
    try {
      const { id } = await api<{ id: number }>("/api/plots", sel);
      localStorage.removeItem(PENDING_KEY);
      router.push(`/plot/${id}/edit`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      api<{ plots: WallPlot[] }>("/api/plots").then((d) => setPlots(d.plots)).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  const cost = sel ? sel.w * sel.h : 0;
  const balanceCredits = Math.floor(balanceUnits / 3);
  const missing = Math.max(0, cost - balanceCredits);
  // Smallest buy that covers the plot, bonus credits included.
  const pack = missing > 0 ? eurForCredits(missing) : null;
  const leftoverTurns = pack === null ? 0 : balanceUnits + creditsForEur(pack) * 3 - cost * 3;
  const freeTurns = freeTurnsForPixels(cost);
  const hoverFree =
    mode === "select" && cursor && !dragging && !hover && cursor.wx >= 0 && cursor.wy >= 0 && cursor.wx < WALL && cursor.wy < WALL;

  return (
    <div className="wall-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => {
          setHover(null);
          setCursor(null);
        }}
        onContextMenu={(e) => e.preventDefault()}
        style={{ cursor: hover ? "pointer" : mode === "select" ? "crosshair" : "grab" }}
      />
      <div className="toolbar">
        <button className={mode === "select" ? "" : "secondary"} onClick={() => setMode("select")}>▦ Pick pixels</button>
        <button className={mode === "move" ? "" : "secondary"} onClick={() => setMode("move")}>✥ Move</button>
        <button className="secondary" onClick={() => zoom(1.5)} aria-label="Zoom in">+</button>
        <button className="secondary" onClick={() => zoom(1 / 1.5)} aria-label="Zoom out">−</button>
        <button className="secondary" onClick={showAll}>Whole wall</button>
      </div>
      <canvas
        ref={minimapRef}
        className="minimap"
        onPointerDown={onMinimap}
        onPointerMove={(e) => e.buttons === 1 && onMinimap(e)}
        title="Overview: click to jump"
      />
      {dragging && sel && cursor && (
        <div className={`size-badge ${selBlocked ? "bad" : ""}`} style={{ left: cursor.sx + 16, top: cursor.sy + 16 }}>
          <b>{sel.w} × {sel.h}</b> = {cost.toLocaleString("en-US")} px · <b>{eur(cost)}</b> · {freeTurns} free AI turns
          {selBlocked && <div className="small">overlaps a taken plot</div>}
        </div>
      )}
      {hoverFree && cursor && (
        <div className="tooltip" style={{ left: cursor.sx + 14, top: cursor.sy + 14 }}>
          Free pixel ({Math.floor(cursor.wx)}, {Math.floor(cursor.wy)}) · 1 € <span className="muted">· drag to pick more</span>
        </div>
      )}
      {hover && (
        <div className="tooltip" style={{ left: hover.sx + 14, top: hover.sy + 14 }}>
          <b>{hover.plot.title}</b> by {hover.plot.owner}
          {!hover.plot.live && <span className="muted"> (being built)</span>}
          {hover.plot.live && hover.plot.rating_count > 0 && hover.plot.rating_avg !== null && (
            <span> · <span className="star on">★</span> {hover.plot.rating_avg.toFixed(1)}</span>
          )}
          {hover.plot.live && <span className="muted"> · click to play</span>}
          {hover.plot.categories.length > 0 && <div className="muted small">{hover.plot.categories.join(", ")}</div>}
        </div>
      )}
      {mode === "select" && (
        <div className="panel buybox">
          {!sel ? (
            <>
              <div className="buybox-title">Claim your spot</div>
              <p className="small muted" style={{ margin: "4px 0 10px" }}>
                Click a pixel or drag over free pixels. Scroll to zoom, the map bottom-left jumps around the wall. <b>1 pixel = 1 €.</b> Every plot comes with {FREE_TURNS_PER_PIXEL} free AI turns per pixel (up to {MAX_FREE_TURNS}).
              </p>
              <div className="small muted" style={{ marginBottom: 6 }}>Or start with a size:</div>
              <div className="presets">
                {PRESETS.map((n) => (
                  <button key={n} className="secondary" onClick={() => preset(n)}>
                    {n} × {n}
                    <span>{eur(n * n)}</span>
                  </button>
                ))}
              </div>
              {error && <div className="error">{error}</div>}
            </>
          ) : (
            <>
              <div className="buybox-title">
                {sel.w} × {sel.h} <span className="muted small">at ({sel.x}, {sel.y})</span>
              </div>
              <div className="price-line">
                <span className="price">{eur(cost)}</span>
                <span className="muted small">{cost.toLocaleString("en-US")} pixel{cost === 1 ? "" : "s"} = {cost.toLocaleString("en-US")} credit{cost === 1 ? "" : "s"}</span>
              </div>
              <div className="free-turns small">🎁 Includes <b>{freeTurns} free AI turns</b> to build your game</div>
              {selBlocked ? (
                <div className="error">Part of this area is taken. Move or shrink your selection.</div>
              ) : (
                <ul className="buy-points small">
                  <li>Your name on these pixels, nobody else can buy them</li>
                  <li>AI builds the game you describe, the first {freeTurns} turn{freeTurns === 1 ? " is" : "s are"} free</li>
                  {userId === null && <li>Credits from {packages[0]} €, bigger buys get bonus credits, leftovers pay for AI turns</li>}
                  {userId !== null && missing > 0 && pack !== null && (
                    <li>
                      Buying {pack} € covers it{leftoverTurns > 0 ? ` and leaves ${leftoverTurns} extra AI turns` : ""}
                    </li>
                  )}
                </ul>
              )}
              <div className="row" style={{ marginTop: 10 }}>
                {userId === null ? (
                  <a className="btn grow" href="/login?mode=signup&next=/%23wall" onClick={savePending}>Create free account to claim</a>
                ) : missing > 0 ? (
                  <a className="btn grow" href={`/credits?need=${missing}`} onClick={savePending}>
                    Get credits ({balanceCredits > 0 ? `you have ${balanceCredits}, ` : ""}need {missing} more)
                  </a>
                ) : (
                  <button className="grow" disabled={busy || selBlocked} onClick={buy}>{busy ? "Claiming…" : `Claim for ${cost} credit${cost === 1 ? "" : "s"}`}</button>
                )}
                <button
                  className="secondary"
                  onClick={() => {
                    setSel(null);
                    localStorage.removeItem(PENDING_KEY);
                  }}
                >
                  Clear
                </button>
              </div>
              {userId === null && <div className="small muted" style={{ marginTop: 6 }}>We keep your selection while you sign up.</div>}
              {error && <div className="error">{error}</div>}
            </>
          )}
        </div>
      )}
      {mode === "move" && (
        <button className="buybox-reopen" onClick={() => setMode("select")}>▦ Claim pixels</button>
      )}
    </div>
  );
}
