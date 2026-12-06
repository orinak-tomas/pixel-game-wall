"use client";

import { useState } from "react";
import { api } from "../components/api";

export default function BuyCredits({
  packages,
  stripeReady,
  testPayments = false,
  devCredits,
  need = 0,
}: {
  packages: number[];
  stripeReady: boolean;
  testPayments?: boolean;
  devCredits: boolean;
  need?: number;
}) {
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const recommended = need > 0 ? (packages.find((p) => p >= need) ?? null) : null;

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
    <div>
      <div className="packs">
        {packages.map((eur) => {
          const side = Math.floor(Math.sqrt(eur));
          return (
            <div key={eur} className={`pack panel ${eur === recommended ? "pack-rec" : ""}`}>
              {eur === recommended && <span className="pack-badge">Covers your plot</span>}
              <div className="pack-credits">{eur} credits</div>
              <div className="pack-price">{eur} €</div>
              <div className="small muted">
                up to {eur} pixels (e.g. {side} × {side})
                <br />or {eur * 3} AI turns
              </div>
              <button disabled={!(stripeReady || testPayments) || busy !== null} onClick={() => buy(eur)} className={eur === recommended ? "" : "secondary"}>
                {busy === eur ? (testPayments ? "Adding…" : "Opening…") : testPayments ? `Test buy ${eur} €` : `Buy ${eur} €`}
              </button>
            </div>
          );
        })}
      </div>
      {need > 0 && recommended === null && (
        <p className="small muted">Your plot needs more than the largest pack. You can buy several packs; credits add up.</p>
      )}
      {testPayments && (
        <p className="small">
          <b>Test site:</b> buying adds the credits right away. No payment is taken.
        </p>
      )}
      {!stripeReady && !testPayments && <p className="small muted">Payments are not configured on this server yet.</p>}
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
