"use client";

import { useState } from "react";
import { api } from "../components/api";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/api/auth/${mode}`, mode === "signup" ? { email, name, password } : { email, password });
      window.location.href = "/";
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ maxWidth: 420 }}>
      <h1>{mode === "login" ? "Sign in" : "Create an account"}</h1>
      <form className="panel" onSubmit={submit}>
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
          <button disabled={busy}>{mode === "login" ? "Sign in" : "Create account"}</button>
          <button type="button" className="secondary" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
            {mode === "login" ? "New here? Create an account" : "I have an account"}
          </button>
        </div>
        {error && <div className="error">{error}</div>}
      </form>
    </main>
  );
}
