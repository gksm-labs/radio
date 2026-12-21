"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AudioLines, Check, ChevronDown, Copy, Heart, ListMusic, LockKeyhole, Radio, Send, Trash2, X } from "lucide-react";
import type { Track } from "../lib/music";
import { labels, type Broadcast, type Receipt } from "../lib/queue";
import { when } from "../lib/time";
import { Header, TrackInfo, errorText, post } from "./ui";
import { Picker } from "./picker";
import { Challenge } from "./challenge";

function savedReceipts(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem("radio:ids") || "[]");
    return saved.filter((id: unknown) => typeof id === "string" && /^[\da-f]{48}$/.test(id)).slice(0, 25);
  } catch { return []; }
}

function receiptTime(row: Receipt) {
  if (row.state === "playing") return when(row.started, "since");
  if (row.state === "pending" || row.state === "ready") return `odoslané ${when(row.created)}`;
  return when(row.finished);
}

function OnAir({ air }: { air: Broadcast | null }) {
  if (!air?.now && !air?.recent.length) return null;
  return <section className="onair">
    <h2 className="inline"><Radio size={21}/>Vo vysielaní</h2>
    {air.now && <div className="nowPlaying">
      <TrackInfo track={air.now.track}/>
      <small className="stamp">Práve hrá {when(air.now.started, "since")}</small>
    </div>}
    {air.recent.length > 0 && <>
      <h3>Naposledy odohrané</h3>
      <ul className="recent">
        {air.recent.map((row, i) => <li key={`${row.track.key}-${row.finished}-${i}`}>
          <span className="metadata"><b>{row.track.title}</b><small>{row.track.artist}</small></span>
          <small className="stamp">{when(row.finished)}</small>
        </li>)}
      </ul>
    </>}
  </section>;
}

function History({ ids }: { ids: string[] }) {
  const [rows, setRows] = useState<(Receipt | null)[]>([]);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState("");
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let pending = false;
    async function poll() {
      if (document.hidden || pending || !ids.length) return;
      clearTimeout(timer);
      pending = true;
      try {
        const data = await post("/api/status", ids);
        if (active) { setRows(data); setError(false); }
      } catch { if (active) setError(true); }
      pending = false;
      if (active) timer = setTimeout(poll, 10000);
    }
    void poll();
    document.addEventListener("visibilitychange", poll);
    return () => { active = false; clearTimeout(timer); document.removeEventListener("visibilitychange", poll); };
  }, [ids]);
  return <>
    {error && <p className="error">Stav sa nepodarilo obnoviť. Skúšame znova.</p>}
    {rows.map((row, i) => row ? <div key={ids[i]} className="receipt">
      <TrackInfo track={row.track}/>
      <div className="line"><span><strong>{labels[row.state]}</strong>
        {receiptTime(row) && <small className="stamp">{receiptTime(row)}</small>}</span>
        <button className="textBtn" onClick={async () => {
          const link = `${location.origin}/#stav=${ids[i]}`;
          try { await navigator.clipboard.writeText(link); setCopied(ids[i]); }
          catch { window.prompt("Súkromný odkaz na stav žiadosti", link); }
        }}><Copy size={15}/>{copied === ids[i] ? "Skopírované" : "Kopírovať odkaz"}</button>
      </div>
    </div> : <p key={ids[i]}>Žiadosť sa nenašla.</p>)}
  </>;
}

export default function Page() {
  const [track, setTrack] = useState<Track | null>(null);
  const [dedicate, setDedicate] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [message, setMessage] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const [clearError, setClearError] = useState(false);
  const [mode, setMode] = useState<"form" | "sent" | "history">("form");
  const [open, setOpen] = useState(true);
  const [air, setAir] = useState<Broadcast | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [unconfirmed, setUnconfirmed] = useState("");
  const recovering = !open && !!unconfirmed && !!track;
  const canSend = open || recovering;
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let saved = savedReceipts();
    const receipt = location.hash.match(/^#stav=([\da-f]{48})$/)?.[1];
    if (receipt) {
      saved = [receipt, ...saved.filter(id => id !== receipt)];
      setMode("history");
      window.history.replaceState(null, "", "/");
    }
    setIds(saved.slice(0, 25));
    async function refresh() {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/requests", { cache: "no-store", signal: AbortSignal.timeout(8000) });
        if (res.ok) {
          const data: Broadcast = await res.json();
          setOpen(data.open);
          setAir(data);
        }
      } catch { /* keep the draft available offline */ }
    }
    void refresh();
    const timer = setInterval(refresh, 30000);
    function onStorage(event: StorageEvent) {
      if ((event.key === "radio:ids" || event.key === null) && event.newValue === null) {
        setIds([]);
        setMode(current => current === "sent" ? "history" : current);
      }
    }
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  function clearHistory() {
    if (!window.confirm("Vymazať odkazy na žiadosti z tohto prehliadača? Žiadosti v štúdiu zostanú.")) return;
    try { localStorage.removeItem("radio:ids"); }
    catch { setClearError(true); return; }
    setClearError(false);
    setIds([]);
    setMode("history");
  }

  function remember(receipt: string) {
    // Another tab may have cleared the browser history while the request was in flight.
    const next = [receipt, ...savedReceipts().filter(id => id !== receipt)].slice(0, 25);
    setIds(next);
    try { localStorage.setItem("radio:ids", JSON.stringify(next)); } catch {}
    setUnconfirmed("");
  }
  async function send(e: FormEvent) {
    e.preventDefault();
    if (!track || !canSend || busy || !token) return;
    setBusy(true);
    setError("");
    const nonce = unconfirmed || crypto.randomUUID();
    try {
      const { receipt } = await post("/api/requests", {
        track, recipient: dedicate ? recipient : "", message: dedicate ? message : "", token, nonce
      });
      remember(receipt);
      setMode("sent");
      setRecipient(""); setMessage(""); setDedicate(false); setTrack(null);
      card.current?.scrollIntoView({ block: "nearest" });
    } catch (e) {
      if (e instanceof Error && "priorReceipt" in e && typeof e.priorReceipt === "string") {
        remember(e.priorReceipt);
      } else if (!(e instanceof Error && "status" in e) || Number(e.status) >= 500) {
        // The Worker may have committed the write before the response was lost.
        setUnconfirmed(nonce);
      } else if (e.status === 409) {
        setUnconfirmed("");
      }
      setError(errorText(e));
      setToken(""); setAttempt(n => n + 1);
    } finally { setBusy(false); }
  }
  return <div className="student">
    <Header><button className="pill" disabled={busy} onClick={() => setMode(mode === "form" ? "history" : "form")}>
      {mode === "form" ? <><ListMusic size={19}/>Moje žiadosti</> : <><X size={18}/>Zavrieť</>}
    </button></Header>
    <main>
      <section className="hero">
        <div className="poster">
          <h1>Vianoce <br/>na gympli</h1>
          <p>Venuj pesničku niekomu, koho chceš potešiť.</p>
          <img className="radio" src="/radio.svg" width="436" height="324" alt=""/>
        </div>
      </section>
      <div className="sheet" ref={card}>
        {mode !== "form" && <section>
          <h2 className="inline">{mode === "sent" ? <><Check/>Žiadosť je v štúdiu</> : <><ListMusic/>Moje žiadosti</>}</h2>
          {ids.length ? <>
            <History ids={ids}/>
            <button type="button" className="textBtn" onClick={clearHistory}>
              <Trash2 size={16}/>Vymazať históriu z prehliadača
            </button>
            {clearError && <p className="error" role="alert">Históriu sa nepodarilo vymazať. Vymaž údaje stránky v nastaveniach prehliadača.</p>}
          </> : <p>Tu nájdeš stav pesničiek odoslaných z tohto prehliadača.</p>}
          <button className="primary" onClick={() => setMode("form")}>{mode === "sent" ? "Vybrať ďalšiu pesničku" : "Späť na výber"}</button>
        </section>}
        <form hidden={mode !== "form"} onSubmit={send}>
          {!open && <p className="notice">Príjem žiadostí je pozastavený. {recovering
            ? "Môžeš overiť, či tvoja žiadosť dorazila."
            : "Keď ho rádio otvorí, môžeš poslať svoju pesničku."}</p>}
          <fieldset disabled={busy || recovering}>
            <Picker track={track} choose={t => { setTrack(t); setError(""); }}/>
            <div className="dedication">
              <button type="button" className="disclosure" aria-expanded={dedicate} onClick={() => setDedicate(!dedicate)}>
                <Heart size={21}/>{dedicate ? "Venovanie" : "Pridať venovanie"}<ChevronDown size={20}/>
              </button>
              {dedicate && <div className="dedFields">
                <label>Pre koho<input value={recipient} maxLength={60} placeholder="Napríklad pre pani učiteľku" onChange={e => setRecipient(e.target.value)}/></label>
                <label>Odkaz do éteru<textarea value={message} maxLength={180} placeholder="Čo máme prečítať v rádiu?" onChange={e => setMessage(e.target.value)} /></label>
                <small>{message.length}/180</small>
              </div>}
            </div>
          </fieldset>
          {track && canSend && mode === "form" && <Challenge key={attempt} onToken={setToken}/>}
          {error && <p role="alert" className="error">{error}</p>}
          <button className="primary" type={track ? "submit" : "button"} disabled={busy || !canSend || (!!track && !token)}
            onClick={() => { if (!track) { document.getElementById("song")?.focus(); setError("Najprv vyber pesničku alebo ju zadaj ručne."); }}}>
            <Send size={20}/>{busy ? "Odosielam…" : track && canSend && !token ? "Overujem…" :
              recovering ? "Overiť odoslanie" : "Poslať do rádia"}
          </button>
        </form>
      </div>
      <OnAir air={air}/>
    </main>
    <footer><a href="https://gymmo.edupage.org"><AudioLines size={18}/>Gymnázium Karola Štúra v Modre</a><a href="/studio"><LockKeyhole size={15}/>Štúdio</a></footer>
  </div>;
}
