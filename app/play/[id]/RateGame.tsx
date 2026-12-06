"use client";

import { useState } from "react";
import { api } from "../../components/api";
import Stars from "../../components/Stars";

type Props = { plotId: number; avg: number | null; count: number; mine: number | null; canRate: boolean; reason?: string };

export default function RateGame(props: Props) {
  const [avg, setAvg] = useState(props.avg);
  const [count, setCount] = useState(props.count);
  const [mine, setMine] = useState(props.mine);
  const [hover, setHover] = useState(0);
  const [error, setError] = useState("");

  async function rate(stars: number) {
    setError("");
    try {
      const r = await api<{ mine: number; avg: number; count: number }>(`/api/plots/${props.plotId}/rate`, { stars });
      setMine(r.mine);
      setAvg(r.avg);
      setCount(r.count);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const shown = hover || mine || 0;
  return (
    <div className="row rate">
      <Stars avg={avg} count={count} />
      {props.canRate ? (
        <span className="row" style={{ gap: 4 }} onMouseLeave={() => setHover(0)}>
          <span className="small muted">{mine ? "Your rating:" : "Rate it:"}</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              className={`star-btn ${n <= shown ? "on" : ""}`}
              aria-label={`${n} star${n === 1 ? "" : "s"}`}
              onMouseEnter={() => setHover(n)}
              onClick={() => rate(n)}
            >
              ★
            </button>
          ))}
        </span>
      ) : (
        props.reason && <span className="small muted">{props.reason}</span>
      )}
      {error && <span className="error" style={{ marginTop: 0 }}>{error}</span>}
    </div>
  );
}
