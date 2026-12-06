"use client";

import { useState } from "react";
import { api } from "../components/api";

export default function BuyCredits({ packages, stripeReady, devCredits }: { packages: number[]; stripeReady: boolean; devCredits: boolean }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function buy(eur: number) {
    setBusy(eur);
    setError("");
    try {
      const { url } = await api<{ url: string }>("/api/credits/checkout", { eur });
      window.location.href = url;
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  }

  return (
    <div className="panel">
      <div className="row">
        {packages.map((eur) => (
          <button key={eur} disabled={!stripeReady || busy !== null} onClick={() => buy(eur)}>
            {busy === eur ? "Opening…" : `${eur} credits · ${eur} €`}
          </button>
        ))}
      </div>
      {!stripeReady && <p className="small muted">Payments are not configured on this server yet.</p>}
      {devCredits && (
        <p className="small">
          <button
            className="secondary"
            onClick={async () => {
              await api("/api/credits/dev-grant", {});
              window.location.reload();
            }}
          >
            Dev only: add 20 free credits
          </button>
        </p>
      )}
      {error && <div className="error">{error}</div>}
    </div>
  );
}
