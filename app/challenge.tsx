"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render(element: HTMLElement, options: Record<string, unknown>): string;
      remove(id: string): void;
    };
  }
}

const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ||
  (process.env.NODE_ENV === "development" ? "1x00000000000000000000AA" : "");

export function Challenge({ onToken }: { onToken: (token: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!sitekey || !ready || !window.turnstile || !box.current) return;
    const api = window.turnstile;
    const id = api.render(box.current, {
      sitekey, action: "request_song", theme: "light", size: "flexible", language: "sk",
      appearance: "interaction-only", "refresh-expired": "auto",
      callback: (token: string) => { setFailed(false); onToken(token); },
      "expired-callback": () => onToken(""),
      "error-callback": () => { setFailed(true); onToken(""); return true; }
    });
    return () => { api.remove(id); onToken(""); };
  }, [ready, attempt, onToken]);
  if (!sitekey) return <p className="error">Chýba nastavenie overenia Turnstile. Kontaktuj správcu rádia.</p>;
  return <>
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      onReady={() => setReady(true)} onError={() => setFailed(true)}/>
    <div ref={box} />
    {failed && <p className="error">Overenie sa nepodarilo. {ready ?
      <button type="button" className="textBtn" onClick={() => {setFailed(false);setAttempt(a => a+1);}}>Zopakovať</button>
      : "Povoľ načítanie Cloudflare a obnov stránku."}</p>}
  </>;
}
