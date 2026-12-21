"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { QrDialog } from "./qr-dialog";
import { ArrowDown, ArrowUp, Check, ExternalLink, Headphones, LogOut, Play, QrCode, SkipForward, X } from "lucide-react";
import { historySize, labels, type Item, type Operation, type Snapshot } from "../../lib/queue";
import { Header, TrackInfo, errorText, post } from "../ui";
import { when } from "../../lib/time";
import "./studio.css";

function Source({ item }: { item: Item }) {
  const { url, title, artist, source, key } = item.track;
  const youtube = key.startsWith("yt:") && source === "YouTube Music";
  const spotify = source === "Spotify";
  const query = [artist, title].filter(Boolean).join(" ");
  // Spotify's mobile web player redirects desktop search links to /search/recent.
  const searchPath = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ? "search/all" : "search";
  const youtubeUrl = !spotify && url;
  return <div className="source">
    <a href={youtubeUrl || `https://www.youtube.com/results?${new URLSearchParams({search_query: query})}`}
      target="_blank" rel="noopener noreferrer">
      {youtubeUrl ? `Otvoriť ${source}` : "Dohľadať na YouTube"}<ExternalLink size={15}/>
    </a>
    {youtube && <a target="_blank" rel="noopener noreferrer" href={`https://www.youtube.com/watch?v=${key.slice(3)}`}>YouTube<ExternalLink size={15}/></a>}
    <a href={spotify ? url : `https://open.spotify.com/${searchPath}/${encodeURIComponent(query)}`}
      title={spotify ? "Otvoriť skladbu na Spotify" : "Vyhľadať skladbu na Spotify"}
      target="_blank" rel="noopener noreferrer">
      Prehrať cez Spotify<ExternalLink size={15}/>
    </a>
  </div>;
}

type Controls = {
  item: Item;
  action: (op: Operation, id?: number) => void;
  duplicate?: boolean;
  playing?: boolean;
  index?: number;
  count?: number;
};

function Song({ item, action, duplicate, playing, index, count }: Controls) {
  const { id, state, track, recipient, message, hidden } = item;
  const act = (op: Operation) => () => action(op, id);
  const stamp = state === "playing" ? when(item.started, "since") :
    ["played", "skipped", "rejected"].includes(state) ? when(item.finished) : "";
  return <article className={`entry ${state}`}>
    <div className="line">
      <small>#{id} &nbsp; {new Date(item.created).toLocaleTimeString("sk", { hour: "2-digit", minute: "2-digit" })}</small>
      {state === "ready" && index !== undefined ? <div className="tools">
        <b>{index + 1}. v poradí</b>
        <button aria-label="Posunúť vyššie" disabled={!index} onClick={act("up")}><ArrowUp size={18}/></button>
        <button aria-label="Posunúť nižšie" disabled={index === (count ?? 0)-1} onClick={act("down")}><ArrowDown size={18}/></button>
      </div> : <b>{labels[state]}{stamp && <small className="stamp">{stamp}</small>}</b>}
    </div>
    <TrackInfo track={track}/>
    <Source item={item}/>
    {(duplicate || track.explicit || !track.url) && <div className="flags">
      {duplicate && <span>Opakovaná skladba</span>}{track.explicit && <span>Explicitný obsah</span>}{!track.url && <span>Treba dohľadať</span>}
    </div>}
    {(recipient || message) && <div className="ded">
      {hidden ? <i>Venovanie vynechané</i> : <>{recipient && <b>Pre: {recipient}</b>}{message && <p>{message}</p>}</>}
      {["pending","ready","playing"].includes(state) && <button className="textBtn" onClick={act("hide")}>{hidden ? "Obnoviť venovanie" : "Vynechať venovanie"}</button>}
    </div>}
    <div className="actions">
      {state === "pending" && <>
        <button className="control blue" onClick={act("approve")}><Check size={18}/>Schváliť</button>
        <button className="control" onClick={act("reject")}>Zamietnuť</button>
      </>}
      {state === "ready" && <button className="control blue" disabled={playing} onClick={act("play")}><Play size={16}/>Označiť ako hrajúcu</button>}
      {state === "playing" && <button className="control gold" onClick={act("finish")}><Check size={17}/>Označiť ako odohrané</button>}
      {(state === "ready" || state === "playing") && <button className="control" onClick={act("skip")}><SkipForward size={15}/>Preskočiť</button>}
      {(state === "skipped" || state === "rejected") && <button className="control" onClick={act("restore")}>Vrátiť na schválenie</button>}
    </div>
  </article>;
}

export default function Studio() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const [history, setHistory] = useState(false);
  const [page, setPage] = useState(0);
  const endpoint = history ? `/studio/api?history=${page}` : "/studio/api";
  const [qr, setQr] = useState(false);
  const seq = useRef(0);
  const mask = useCallback(() => {
    // Invalidate pending responses as well as the visible snapshot.
    seq.current++;
    setData(null);
    setQr(false);
  }, []);
  useEffect(() => {
    function suspend() { mask(); setSuspended(true); }
    function visibility() {
      if (document.hidden) suspend();
      else setSuspended(false);
    }
    function disconnected() { mask(); setOffline(true); }
    visibility();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", visibility);
    window.addEventListener("offline", disconnected);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("pageshow", visibility);
      window.removeEventListener("offline", disconnected);
    };
  }, [mask]);
  const refresh = useCallback(async () => {
    if (document.hidden) return;
    const n = ++seq.current;
    try {
      const res = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(6000) });
      if (res.status === 401) {
        if (n === seq.current) { mask(); setLocked(true); }
        return;
      }
      if (!res.ok) throw Error();
      const next = await res.json();
      if (n === seq.current) {
        setData(next); setOffline(false); setLocked(false);
        if (page && page * historySize >= next.historyCount) setPage(page - 1);
      }
    } catch { if (n === seq.current) { mask(); setOffline(true); } }
  }, [endpoint, page, mask]);
  useEffect(() => {
    if (busy || locked || suspended) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function loop() {
      await refresh();
      if (active) timer = setTimeout(loop, 3000);
    }
    void loop();
    return () => { active = false; clearTimeout(timer); };
  }, [busy, locked, suspended, refresh]);
  async function send(payload: { password: string } | { op: Operation | "logout" | "logoutAll"; id?: number; version?: number }) {
    if (busy) return;
    const n = ++seq.current;
    setBusy(true);
    setError("");
    try {
      const result = await post(endpoint, payload);
      if ("password" in payload) setLocked(false);
      else if (payload.op === "logout" || payload.op === "logoutAll") { mask(); setLocked(true); }
      else if (n === seq.current && !document.hidden) setData(result);
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 401 && !("password" in payload)) { mask(); setLocked(true); }
      else if (!status || status >= 500) { mask(); setOffline(true); }
      setError(errorText(e));
    }
    finally { setBusy(false); }
  }
  function action(op: Operation, id?: number) {
    if (data) void send({ op, id, version: data.version });
  }
  const items = data?.items ?? [];
  const pending = items.filter(i => i.state === "pending").sort((a,b) => a.id-b.id);
  const ready = items.filter(i => i.state === "ready");
  const current = items.find(i => i.state === "playing");
  const past = items.filter(i => ["played","skipped","rejected"].includes(i.state)).sort((a,b) => b.updated-a.updated);
  const row = (item: Item, index: number) => <Song key={item.id} item={item} action={action} index={index} playing={!!current}
    count={ready.length} duplicate={item.duplicate}/>;
  return <div className="studio">
    <Header>{data && <>
      <button className="pill" aria-label="QR kód" onClick={() => setQr(true)}><QrCode size={18}/> QR kód</button>
      <button aria-label="Odhlásiť sa" title="Odhlásiť sa" disabled={busy} onClick={() => send({op:"logout"})}><LogOut size={20}/></button>
    </>}</Header>
    {locked ? <form className="login" onSubmit={e => {
      e.preventDefault();
      void send({password: String(new FormData(e.currentTarget).get("password"))});
    }}>
      <Headphones size={38} color="#244ad7"/><h1>Štúdio</h1>
      <label>Heslo<input name="password" autoComplete="current-password" type="password" required /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary" disabled={busy}>Prihlásiť sa</button>
    </form> : !data ? <p className="wrap">{offline ? "Čakám na spojenie so štúdiom…" : "Načítavam štúdio…"}</p> :
    <main className="board">
      <div className="line boardTop"><h1>Štúdio</h1>
        <div className="tools"><b>{data.open ? "Príjem otvorený" : "Príjem pozastavený"}</b>
          <button className="control" disabled={busy} onClick={() => action(data.open ? "close" : "open")}>{data.open ? "Pozastaviť" : "Otvoriť"}</button>
        </div>
      </div>
      {error && <div className="line error" role="alert">{error}<button onClick={() => setError("")} aria-label="Zavrieť"><X/></button></div>}
      <fieldset disabled={busy} className="columns">
        <section>
          <div className="tabs">
            <button aria-pressed={!history} onClick={() => setHistory(false)}>Na schválenie ({pending.length})</button>
            <button aria-pressed={history} onClick={() => {setHistory(true);setPage(0);}}>História ({data.historyCount})</button>
          </div>
          {history ? past.length ? past.map(row) : <p>{data.historyCount ? "Načítavam…" : "História je zatiaľ prázdna."}</p> :
            pending.length ? pending.map(row) : <p>Nové žiadosti sa tu zobrazia automaticky.</p>}
          {history && data.historyCount > historySize && <div className="line">
            <button className="control" disabled={!page} onClick={() => setPage(page-1)}>Novšie</button>
            {page+1} / {Math.ceil(data.historyCount/historySize)}
            <button className="control" disabled={(page+1)*historySize >= data.historyCount} onClick={() => setPage(page+1)}>Staršie</button>
          </div>}
        </section>
        <section>
          <h2>Vysielanie</h2>
          {current ? <Song item={current} action={action}/> : <div className="empty">
            <Headphones size={26}/><b>Teraz nič nehrá</b>
            <p>Otvor skladbu v prehrávači, spusti ju a označ ju ako hrajúcu.</p>
          </div>}
          <h2>V poradí ({ready.length})</h2>
          {ready.length ? ready.map(row) : <p>Tu nájdeš schválené pesničky.</p>}
        </section>
      </fieldset>
      <button className="textBtn" disabled={busy} onClick={() => {
        if (window.confirm("Odhlásiť všetky zariadenia zo štúdia vrátane tohto? Všetci moderátori sa budú musieť znova prihlásiť.")) {
          void send({op:"logoutAll"});
        }
      }}><LogOut size={16}/>Odhlásiť všetky zariadenia</button>
      {qr && <QrDialog close={() => setQr(false)}/>}
    </main>}
  </div>;
}
