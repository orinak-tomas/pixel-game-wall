"use client";

import { useState } from "react";
import { api } from "../components/api";
import { bonusPercent, creditsForEur, eurForCredits, freeTurnsForPixels, MAX_PURCHASE_EUR, MIN_PURCHASE_EUR } from "@/lib/config";

type Props = {
  packages: number[];
  stripeReady: boolean;
  testPayments?: boolean;
  devCredits: boolean;
  need?: number;
};

function Bonus({ eur }: { eur: number }) {
  const pct = bonusPercent(eur);
  if (pct === 0) return null;
  return (
    <span className="small" style={{ color: "var(--accent)", fontWeight: 700 }}>
      +{creditsForEur(eur) - eur} bonus ({pct} %)
    </span>
  );
}

export default function BuyCredits({ packages, stripeReady, testPayments = false, devCredits, need = 0 }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const needEur = need > 0 ? eurForCredits(need) : 0;
  const [custom, setCustom] = useState(String(needEur > 0 && !packages.includes(needEur) ? needEur : 30));
  const canBuy = stripeReady || testPayments;
  const customEur = Number(custom);
  const customValid = Number.isInteger(customEur) && customEur >= MIN_PURCHASE_EUR && customEur <= MAX_PURCHASE_EUR;

  async function buy(eur: number, key: string) {
    setBusy(key);
    setError("");
    try {
      const { url } = await api<{ url: string }>("/api/credits/checkout", { eur });
      window.location.href = url;
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  }

  const label = (eur: number, key: string) => (busy === key ? (testPayments ? "Adding…" : "Opening…") : `${testPayments ? "Test buy" : "Buy"} ${eur} €`);

  return (
    <div>
      {need > 0 && creditsForEur(needEur) >= need && (
        <div className="panel pack pack-rec" style={{ marginBottom: 16 }}>
          <span className="pack-badge">Exactly for your plot</span>
          <div className="pack-credits">
            {creditsForEur(needEur)} credits {creditsForEur(needEur) > need && <span className="small muted">(you need {need})</span>}
          </div>
          <div className="pack-price">{needEur} €</div>
          <Bonus eur={needEur} />
          <button disabled={!canBuy || busy !== null} onClick={() => buy(needEur, "need")}>
            {label(needEur, "need")}
          </button>
        </div>
      )}
      <div className="packs">
        {packages.map((eur) => {
          const credits = creditsForEur(eur);
          const side = Math.floor(Math.sqrt(credits));
          return (
            <div key={eur} className="pack panel">
              <div className="pack-credits">{credits} credits</div>
              <div className="pack-price">{eur} €</div>
              <Bonus eur={eur} />
              <div className="small muted">
                up to {credits} pixels (e.g. {side} × {side})
                <br />
                <span className="free-turns">+ {freeTurnsForPixels(side * side)} free AI turns</span>
                <br />
                or {credits * 3} AI turns
              </div>
              <button disabled={!canBuy || busy !== null} onClick={() => buy(eur, `p${eur}`)} className="secondary">
                {label(eur, `p${eur}`)}
              </button>
            </div>
          );
        })}
      </div>

      <div className="panel" style={{ marginTop: 16, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <b>Custom amount</b>
        <label className="small" style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <input
            type="number"
            inputMode="numeric"
            min={MIN_PURCHASE_EUR}
            max={MAX_PURCHASE_EUR}
            step={1}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            style={{ width: 120 }}
          />
          €
        </label>
        {customValid ? (
          <span>
            = <b>{creditsForEur(customEur)} credits</b> <Bonus eur={customEur} />
          </span>
        ) : (
          <span className="small muted">
            Whole euros, {MIN_PURCHASE_EUR} to {MAX_PURCHASE_EUR} €
          </span>
        )}
        <button disabled={!canBuy || !customValid || busy !== null} onClick={() => buy(customEur, "custom")} style={{ marginLeft: "auto" }}>
          {customValid ? label(customEur, "custom") : testPayments ? "Test buy" : "Buy"}
        </button>
      </div>
      <p className="small muted">Bonus credits: +10 % from 10 €, +15 % from 20 €, +20 % from 50 €, +25 % from 100 €.</p>

      {testPayments && (
        <p className="small">
          <b>Test site:</b> buying adds the credits right away. No payment is taken.
        </p>
      )}
      {!canBuy && <p className="small muted">Payments are not configured on this server yet.</p>}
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
