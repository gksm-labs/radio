"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, LoaderCircle, PencilLine, Search, X } from "lucide-react";
import { normalized, parseLink, type Track } from "../lib/music";
import { TrackInfo } from "./ui";

const cache = new Map<string, { tracks: Track[]; until: number }>();
const manual: Track = { key: "", source: "Ručne", title: "", artist: "", url: "" };

export function Picker({ track, choose }: { track: Track | null; choose: (t: Track | null) => void }) {
  const [query, setQuery] = useState("");
  const [video, setVideo] = useState(false);
  const [results, setResults] = useState<Track[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const input = useRef<HTMLInputElement>(null);
  const q = query.trim();
  const link = parseLink(q);
  const invalid = /^https?:\/\//i.test(q) && !link;
  const url = link?.url;

  useEffect(() => {
    setResults([]);
    if (track || invalid || q.length < 2) { setState("idle"); return; }
    const key = url || `${video}:${normalized(q)}`;
    const found = cache.get(key);
    if (found && found.until > Date.now()) {
      setResults(found.tracks);
      setState("done");
      return;
    }
    setState("loading");
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: url || q, type: video ? "video" : "music" });
        const res = await fetch(`/api/search?${params}`, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5500)]) });
        if (!res.ok) throw Error();
        const tracks: Track[] = await res.json();
        if (controller.signal.aborted) return;
        if (cache.size >= 50) cache.delete(cache.keys().next().value!);
        cache.set(key, { tracks, until: Date.now() + 180000 });
        setResults(tracks);
        setState("done");
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    }, url ? 0 : 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [q, url, track, video, invalid]);

  if (track) {
    const editable = track.source === "Ručne" || track.key === "unresolved";
    return <>
      <div className="line"><strong>{editable ? "Údaje o pesničke" : "Tvoja pesnička"}</strong>
        <button type="button" className="textBtn" onClick={() => choose(null)}><ArrowLeft size={17}/> Zmeniť</button>
      </div>
      {editable ? <div className="fields">
        <label>Názov pesničky<input autoFocus required maxLength={200} value={track.title} onChange={e => choose({ ...track, title: e.target.value })}/></label>
        <label>Interpret<input required={!track.url} maxLength={200} value={track.artist} onChange={e => choose({ ...track, artist: e.target.value })}/></label>
      </div> : <div className="chosen"><TrackInfo track={track}/></div>}
    </>;
  }
  return <>
    <label htmlFor="song">Nájdi pesničku</label>
    <div className="searchbox">
      <Search aria-hidden size={24}/>
      <input id="song" type="search" autoComplete="off" ref={input} value={query} maxLength={1024}
        placeholder="Názov, interpret alebo odkaz" onChange={e => { setQuery(e.target.value); setVideo(false); }}
        onKeyDown={e => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (results.length) choose(results[0]);
          }
        }}/>
      {q && <button className="iconBtn" type="button" aria-label="Vymazať" onClick={() => {setQuery(""); input.current?.focus();}}><X size={20}/></button>}
    </div>
    <div aria-live="polite">
      {invalid ? <p className="error">Vlož odkaz na jednu skladbu zo Spotify, YouTube alebo YouTube Music.</p>
        : !q ? <p className="hint">Môžeš vložiť aj odkaz zo Spotify, YouTube alebo YouTube Music.</p>
        : q.length < 2 ? <p className="hint">Napíš aspoň dva znaky.</p>
        : state === "loading" ? <p className="hint inline"><LoaderCircle className="spin" size={18}/> Hľadám…</p>
        : state === "error" ? <p className="hint">{link ? "Názov sa nenačítal. Odkaz ponecháme, doplň názov." : "Vyhľadávanie je nedostupné. Zadaj skladbu ručne alebo vlož odkaz."}</p>
        : state === "done" && !results.length && <p className="hint">Nič sa nenašlo. Skús iný názov alebo zadaj pesničku ručne.</p>}
    </div>
    {!!results.length && <div className="results">{results.map(t =>
      <button type="button" className="result" key={t.key} onClick={() => choose(t)}>
        <TrackInfo track={t}/><ChevronRight size={20}/>
      </button>)}</div>}
    <div className="line pickerLinks">
      <button type="button" className="textBtn" onClick={() => choose(link ? { ...link, key: "unresolved" } : { ...manual, title: invalid ? "" : q.slice(0,200) })}>
        <PencilLine size={17}/> Zadať ručne
      </button>
      {q.length >= 2 && !invalid && !link && <button className="textBtn" type="button" onClick={() => setVideo(!video)}>
        {video ? "Hľadať v YouTube Music" : "Hľadať na YouTube"}
      </button>}
    </div>
  </>;
}
