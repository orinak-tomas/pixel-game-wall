"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, apiPatch } from "../../../components/api";
import { GAME_CSP } from "@/lib/gameHtml";
import { CATEGORIES, MAX_CATEGORIES, MAX_DESCRIPTION, MAX_LOGO_BYTES } from "@/lib/gameMeta";
import GameLogo from "../../../components/GameLogo";

type Msg = { id: number; role: string; content: string };
type Version = { id: number; version_no: number; summary: string; created_at: string };
type PlotInfo = { id: number; title: string; color: string; w: number; h: number; x: number; y: number; hidden: boolean; liveVersionId: number | null; description: string; categories: string[]; logo: string | null };

function previewDoc(html: string) {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${GAME_CSP}">`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + meta) : meta + html;
}

export default function Editor(props: {
  plot: PlotInfo;
  initialMessages: Msg[];
  initialDraft: string | null;
  versions: Version[];
  balanceUnits: number;
  freeTurnsLeft: number;
}) {
  const router = useRouter();
  const { plot } = props;
  const [messages, setMessages] = useState(props.initialMessages);
  const [draft, setDraft] = useState(props.initialDraft);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<"" | "chat" | "publish" | "save">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [balance, setBalance] = useState(props.balanceUnits);
  const [freeTurns, setFreeTurns] = useState(props.freeTurnsLeft);
  const [title, setTitle] = useState(plot.title);
  const [color, setColor] = useState(plot.color);
  const [description, setDescription] = useState(plot.description);
  const [categories, setCategories] = useState<string[]>(plot.categories);
  const [logo, setLogo] = useState(plot.logo);
  const [frameKey, setFrameKey] = useState(0);
  const chatRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatRef.current?.scrollTo(0, chatRef.current.scrollHeight);
  }, [messages, busy]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    const text = input.trim();
    setBusy("chat");
    setError("");
    setNotice("");
    setMessages((m) => [...m, { id: Date.now(), role: "user", content: text }]);
    setInput("");
    try {
      const r = await api<{ summary: string; html: string; balance_units: number; free_turns_left: number }>(`/api/plots/${plot.id}/chat`, { message: text });
      setMessages((m) => [...m, { id: Date.now() + 1, role: "assistant", content: r.summary }]);
      setDraft(r.html);
      setFrameKey((k) => k + 1);
      setBalance(r.balance_units);
      setFreeTurns(r.free_turns_left);
    } catch (err) {
      setError((err as Error).message);
      setMessages((m) => m.slice(0, -1));
      setInput(text);
    } finally {
      setBusy("");
    }
  }

  async function publish() {
    setBusy("publish");
    setError("");
    setNotice("");
    try {
      const r = await api<{ version_no: number }>(`/api/plots/${plot.id}/publish`, {});
      setNotice(`Version ${r.version_no} is live.`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function saveDetails() {
    setBusy("save");
    setError("");
    try {
      await apiPatch(`/api/plots/${plot.id}`, { title, color, description, categories });
      setNotice("Saved.");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  function toggleCategory(c: string) {
    setCategories((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : cs.length < MAX_CATEGORIES ? [...cs, c] : cs));
  }

  async function uploadLogo(file: File | null) {
    setError("");
    setNotice("");
    if (!file) return;
    if (file.size > MAX_LOGO_BYTES) {
      setError(`The logo must be at most ${MAX_LOGO_BYTES / 1000} KB. Try a smaller image (256×256 is plenty).`);
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error("Could not read the file."));
      r.readAsDataURL(file);
    });
    setBusy("save");
    try {
      const r = await api<{ logo: string | null }>(`/api/plots/${plot.id}/logo`, { dataUrl });
      setLogo(r.logo);
      setNotice("Logo saved.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function removeLogo() {
    setBusy("save");
    setError("");
    try {
      await api(`/api/plots/${plot.id}/logo`, { dataUrl: null });
      setLogo(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function rollback(v: Version) {
    setError("");
    try {
      await api(`/api/plots/${plot.id}/rollback`, { versionId: v.id });
      window.location.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const turnsLeft = freeTurns + balance;
  return (
    <div className="grid2">
      <div>
        <h1 style={{ marginBottom: 4 }}>{plot.title}</h1>
        <p className="small muted" style={{ marginTop: 0 }}>
          Plot {plot.w}×{plot.h} at ({plot.x}, {plot.y}) · {turnsLeft} AI turn{turnsLeft === 1 ? "" : "s"} left
          {freeTurns > 0 && <> ({freeTurns} free with this plot{balance > 0 ? `, ${balance} from credits` : ""})</>} ·{" "}
          <a href="/credits">buy credits</a>
          {plot.liveVersionId && (
            <>
              {" · "}
              <a href={`/play/${plot.id}`}>open live game</a>
            </>
          )}
        </p>
        {plot.hidden && <p className="error">A moderator took this game down. It can't be edited or published.</p>}

        <div className="panel">
          <div className="chat" ref={chatRef}>
            {messages.length === 0 && (
              <div className="msg system">
                Describe your game, for example: “a snake game where you eat falling stars, gets faster every 10 points”. Each message is one
                AI turn. {freeTurns > 0 ? `This plot has ${freeTurns} free turn${freeTurns === 1 ? "" : "s"}, used before your credits. After that a turn costs 1/3 credit.` : "A turn costs 1/3 credit."}
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`msg ${m.role}`}>{m.content}</div>
            ))}
            {busy === "chat" && <div className="msg system">The AI is building your game. This can take a minute or two…</div>}
          </div>
          <form onSubmit={send}>
            <textarea rows={3} value={input} onChange={(e) => setInput(e.target.value)} placeholder={draft ? "What should change?" : "What game do you want?"} maxLength={2000} />
            <div className="row" style={{ marginTop: 8 }}>
              <button disabled={!!busy || turnsLeft < 1 || plot.hidden}>{busy === "chat" ? "Working…" : "Send (1 turn)"}</button>
              <button type="button" className="secondary" disabled={!draft || !!busy || plot.hidden} onClick={publish}>
                {busy === "publish" ? "Checking…" : "Publish"}
              </button>
            </div>
          </form>
          {error && <div className="error">{error}</div>}
          {notice && <div className="success">{notice}</div>}
        </div>

        <h2>Details</h2>
        <div className="panel">
          <label>Title</label>
          <input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} style={{ width: "100%" }} />
          <label>Description</label>
          <textarea
            rows={3}
            value={description}
            maxLength={MAX_DESCRIPTION}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is the game about and how do you play it?"
          />
          <label>Categories (up to {MAX_CATEGORIES})</label>
          <div className="tags">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                className={`tag ${categories.includes(c) ? "on" : ""}`}
                disabled={!categories.includes(c) && categories.length >= MAX_CATEGORIES}
                onClick={() => toggleCategory(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <label>Colour on the wall</label>
          <div className="row">
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            <button className="secondary" disabled={!!busy} onClick={saveDetails}>Save details</button>
          </div>
          <label>Logo (PNG, JPEG, WebP or GIF, up to {MAX_LOGO_BYTES / 1000} KB, square works best)</label>
          <div className="row">
            <GameLogo src={logo} title={title} color={color} size={56} />
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={!!busy || plot.hidden} onChange={(e) => { uploadLogo(e.target.files?.[0] ?? null); e.target.value = ""; }} />
            {logo && <button type="button" className="secondary" disabled={!!busy} onClick={removeLogo}>Remove</button>}
          </div>
        </div>

        <h2>Versions</h2>
        <div className="panel">
          {props.versions.length === 0 ? (
            <p className="small muted" style={{ margin: 0 }}>Nothing published yet.</p>
          ) : (
            <table>
              <tbody>
                {props.versions.map((v) => (
                  <tr key={v.id}>
                    <td>v{v.version_no}</td>
                    <td>{v.summary}<div className="small muted">{v.created_at.slice(0, 16)}</div></td>
                    <td>
                      {v.id === plot.liveVersionId ? (
                        <span className="success small">live</span>
                      ) : (
                        <button className="secondary" onClick={() => rollback(v)}>Make live</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      <div>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: "0 0 8px" }}>Draft preview</h2>
          {draft && <button className="secondary" onClick={() => setFrameKey((k) => k + 1)}>Restart</button>}
        </div>
        {draft ? (
          <iframe key={frameKey} className="game-frame" sandbox="allow-scripts" srcDoc={previewDoc(draft)} title="Draft preview" />
        ) : (
          <div className="game-frame" style={{ display: "grid", placeItems: "center" }}>
            <span className="muted">Your game appears here.</span>
          </div>
        )}
      </div>
    </div>
  );
}
