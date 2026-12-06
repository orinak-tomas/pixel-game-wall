"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

const WALL = 1000;

type WallPlot = { id: number; x: number; y: number; w: number; h: number; title: string; color: string; live: boolean; owner: string; categories: string[]; rating_avg: number | null; rating_count: number };
type Rect = { x: number; y: number; w: number; h: number };
type View = { scale: number; ox: number; oy: number }; // screen = world * scale + offset

type Props = { userId: number | null; balanceUnits: number; myPlotIds: number[] };

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export default function Wall({ userId, balanceUnits, myPlotIds }: Props) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [plots, setPlots] = useState<WallPlot[]>([]);
  const [view, setView] = useState<View>({ scale: 1, ox: 0, oy: 0 });
  const [mode, setMode] = useState<"move" | "select">("move");
  const [sel, setSel] = useState<Rect | null>(null);
  const [hover, setHover] = useState<{ plot: WallPlot; sx: number; sy: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const drag = useRef<{ kind: "pan" | "select"; sx: number; sy: number; wx: number; wy: number; view: View; moved: boolean } | null>(null);

  useEffect(() => {
    api<{ plots: WallPlot[] }>("/api/plots").then((d) => setPlots(d.plots)).catch(() => {});
  }, []);

  // Fit the wall into the box on first render.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const s = Math.min(el.clientWidth, el.clientHeight) / WALL;
    setView({ scale: s, ox: (el.clientWidth - WALL * s) / 2, oy: (el.clientHeight - WALL * s) / 2 });
  }, []);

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
    if (view.scale >= 6) {
      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.lineWidth = 1 / view.scale;
      const x0 = Math.max(0, Math.floor(-view.ox / view.scale));
      const x1 = Math.min(WALL, Math.ceil((wrap.clientWidth - view.ox) / view.scale));
      const y0 = Math.max(0, Math.floor(-view.oy / view.scale));
      const y1 = Math.min(WALL, Math.ceil((wrap.clientHeight - view.oy) / view.scale));
      ctx.beginPath();
      for (let x = x0; x <= x1; x++) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
      for (let y = y0; y <= y1; y++) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
      ctx.stroke();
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
    ctx.restore();
  }, [plots, view, sel, selBlocked, myPlotIds]);

  function local(e: React.PointerEvent | React.WheelEvent) {
    const r = canvasRef.current!.getBoundingClientRect();
    return { sx: e.clientX - r.left, sy: e.clientY - r.top };
  }

  function onPointerDown(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture(e.pointerId);
    const { sx, sy } = local(e);
    const w = toWorld(sx, sy);
    const kind = mode === "select" && e.button === 0 && !plotAt(w.x, w.y) ? "select" : "pan";
    drag.current = { kind, sx, sy, wx: w.x, wy: w.y, view, moved: false };
    if (kind === "select") setSel(null);
  }

  function onPointerMove(e: React.PointerEvent) {
    const { sx, sy } = local(e);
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

  function onWheel(e: React.WheelEvent) {
    const { sx, sy } = local(e);
    const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
    const scale = Math.min(60, Math.max(0.2, view.scale * factor));
    const w = toWorld(sx, sy);
    setView({ scale, ox: sx - w.x * scale, oy: sy - w.y * scale });
  }

  function zoom(f: number) {
    const el = wrapRef.current!;
    const cx = el.clientWidth / 2;
    const cy = el.clientHeight / 2;
    const w = toWorld(cx, cy);
    const scale = Math.min(60, Math.max(0.2, view.scale * f));
    setView({ scale, ox: cx - w.x * scale, oy: cy - w.y * scale });
  }

  async function buy() {
    if (!sel) return;
    setBusy(true);
    setError("");
    try {
      const { id } = await api<{ id: number }>("/api/plots", sel);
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
  const balanceCredits = balanceUnits / 3;

  return (
    <div className="wall-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => setHover(null)}
        onWheel={onWheel}
        style={{ cursor: mode === "select" ? "crosshair" : "grab" }}
      />
      <div className="toolbar">
        <button className={mode === "move" ? "" : "secondary"} onClick={() => setMode("move")}>Move</button>
        <button className={mode === "select" ? "" : "secondary"} onClick={() => setMode("select")}>Pick pixels</button>
        <button className="secondary" onClick={() => zoom(1.5)} aria-label="Zoom in">+</button>
        <button className="secondary" onClick={() => zoom(1 / 1.5)} aria-label="Zoom out">−</button>
      </div>
      {hover && (
        <div className="tooltip" style={{ left: hover.sx + 14, top: hover.sy + 14 }}>
          <b>{hover.plot.title}</b> by {hover.plot.owner}
          {!hover.plot.live && <span className="muted"> (being built)</span>}
          {hover.plot.live && hover.plot.rating_count > 0 && hover.plot.rating_avg !== null && (
            <span> · <span className="star on">★</span> {hover.plot.rating_avg.toFixed(1)}</span>
          )}
          {hover.plot.categories.length > 0 && <div className="muted small">{hover.plot.categories.join(", ")}</div>}
        </div>
      )}
      {mode === "select" && (
        <div className="panel buybox">
          {!sel ? (
            <p className="small muted" style={{ margin: 0 }}>
              Drag over free pixels, or click one pixel. Zoom in for small plots. 1 pixel = 1 credit.
            </p>
          ) : (
            <>
              <div>
                <b>{sel.w} × {sel.h}</b> at ({sel.x}, {sel.y})
              </div>
              <div className="small muted">{cost} pixel{cost === 1 ? "" : "s"} = {cost} credit{cost === 1 ? "" : "s"}</div>
              {selBlocked && <div className="error">Part of this area is taken.</div>}
              <div className="row" style={{ marginTop: 10 }}>
                {userId === null ? (
                  <a className="btn" href="/login">Sign in to buy</a>
                ) : cost > balanceCredits ? (
                  <a className="btn" href="/credits">Buy credits (you have {Math.floor(balanceCredits)})</a>
                ) : (
                  <button disabled={busy || selBlocked} onClick={buy}>{busy ? "Buying…" : `Buy for ${cost} credits`}</button>
                )}
                <button className="secondary" onClick={() => setSel(null)}>Clear</button>
              </div>
              {error && <div className="error">{error}</div>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
