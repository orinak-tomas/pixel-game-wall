"use client";

import { useEffect, useState } from "react";
import { api } from "../components/api";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState("/");

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("mode") === "signup") setMode("signup");
    const n = sp.get("next") ?? "";
    if (n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\")) setNext(n);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/api/auth/${mode}`, mode === "signup" ? { email, name, password } : { email, password });
      window.location.href = next;
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <div className="auth-pitch">
        <h1>{mode === "login" ? "Welcome back" : "Claim your spot on the wall"}</h1>
        <p className="muted">
          {mode === "login"
            ? "Sign in to claim pixels, build your game with AI and see how it is doing."
            : "A free account lets you claim pixels and build your game. You only pay when you buy credits."}
        </p>
        <ul className="benefits">
          <li>Plots from a single pixel, 1 € each</li>
          <li>AI writes the game, no coding needed</li>
          <li>Publish new versions any time</li>
        </ul>
        {next !== "/" && <p className="small success">Your pixel selection is saved. You&apos;ll be back on the wall right after this.</p>}
      </div>
      <form className="panel" onSubmit={submit}>
        <h2 style={{ marginTop: 0 }}>{mode === "login" ? "Sign in" : "Create a free account"}</h2>
        <label>Email</label>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: "100%" }} />
        {mode === "signup" && (
          <>
            <label>Name shown on your games</label>
            <input required minLength={2} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} style={{ width: "100%" }} />
          </>
        )}
        <label>Password</label>
        <input type="password" required minLength={mode === "signup" ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} style={{ width: "100%" }} />
        <div className="row" style={{ marginTop: 14 }}>
          <button disabled={busy}>{busy ? "One moment…" : mode === "login" ? "Sign in" : "Create account"}</button>
          <button type="button" className="secondary" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
            {mode === "login" ? "New here? Create an account" : "I have an account"}
          </button>
        </div>
        {error && <div className="error">{error}</div>}
      </form>
    </main>
  );
}
