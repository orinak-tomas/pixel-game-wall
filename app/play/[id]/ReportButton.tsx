"use client";

import { useState } from "react";
import { api } from "../../components/api";

export default function ReportButton({ plotId }: { plotId: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"" | "sent" | string>("");

  if (state === "sent") return <span className="success small">Thanks, a moderator will look at it.</span>;
  if (!open) return <button className="secondary" onClick={() => setOpen(true)}>Report</button>;
  return (
    <form
      className="row"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api(`/api/plots/${plotId}/report`, { reason });
          setState("sent");
        } catch (err) {
          setState((err as Error).message);
        }
      }}
    >
      <input required minLength={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What is wrong with this game?" style={{ width: 320 }} />
      <button className="danger">Send report</button>
      {state && <span className="error">{state}</span>}
    </form>
  );
}
