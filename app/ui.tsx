import { Disc3 } from "lucide-react";
import type { Track } from "../lib/music";

export function Header({ children }: { children: React.ReactNode }) {
  return <header className="top"><div className="wrap">
    <a className="brand" href="/"><img src="/gksm.webp" width="53" height="42" alt="GKŠM" />Rádio Gympel</a>
    <div className="tools">{children}</div>
  </div></header>;
}

export function TrackInfo({ track }: { track: Track }) {
  return <div className="track">
    <span className="cover"><Disc3 size={27}/>{track.image && <img alt="" src={track.image} loading="lazy"
      onError={e => { e.currentTarget.hidden = true; }} />}</span>
    <span className="metadata"><b>{track.title}</b><small>{[track.artist, track.source, track.duration].filter(Boolean).join(" · ")}</small></span>
  </div>;
}

export async function post(url: string, value: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value), signal: AbortSignal.timeout(10000) });
  const json = await res.json();
  if (!res.ok) throw Object.assign(new Error(json.error || "Skús to znova."), { priorReceipt: json.priorReceipt, status: res.status });
  return json;
}

export function errorText(error: unknown) {
  return error instanceof Error && error.name === "Error" ? error.message : "Spojenie zlyhalo. Skús to znova.";
}
