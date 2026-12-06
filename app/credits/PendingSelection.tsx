"use client";

import { useEffect, useState } from "react";

/** If the visitor picked pixels before buying credits, offer the way back to them. */
export default function PendingSelection() {
  const [sel, setSel] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("pgw:pendingSelection");
      if (raw) setSel(JSON.parse(raw));
    } catch {}
  }, []);
  if (!sel) return null;
  return (
    <div className="panel pending">
      Your {sel.w} × {sel.h} selection is waiting on the wall. <a href="/#wall">Go back and claim it →</a>
    </div>
  );
}
