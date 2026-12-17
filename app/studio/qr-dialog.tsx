"use client";

import { useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

async function jpeg(svg: string, modules: number) {
  const image = new Image();
  image.src = svg;
  await image.decode();
  const canvas = document.createElement("canvas");
  // Keep the edges of every QR square on whole pixels, even for longer domains.
  canvas.width = canvas.height = modules * Math.ceil(1600 / modules);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.98);
}

export function QrDialog({ close }: { close: () => void }) {
  const code = useRef<SVGSVGElement>(null);
  const [failed, setFailed] = useState(false);

  async function download(format: "svg" | "jpg") {
    if (!code.current) return;
    setFailed(false);
    try {
      const xml = new XMLSerializer().serializeToString(code.current);
      const svg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
      const link = document.createElement("a");
      link.download = `radio-gympel-qr.${format}`;
      link.href = format === "svg" ? svg : await jpeg(svg, code.current.viewBox.baseVal.width);
      link.click();
    } catch {
      setFailed(true);
    }
  }

  return <dialog aria-labelledby="qr-title" ref={el => { if (el && !el.open) el.showModal(); }} onClose={close}>
    <div className="line"><h2 id="qr-title">Rádio Gympel</h2><button aria-label="Zavrieť" onClick={close}><X/></button></div>
    <QRCodeSVG ref={code} value={location.origin + "/"} size={360} marginSize={4}
      fgColor="#091b45" title="QR kód na výber pesničky"/>
    <p>{location.origin}</p>
    <div className="actions">
      <button className="control blue" onClick={() => download("svg")}><Download size={17}/>Stiahnuť SVG</button>
      <button className="control" onClick={() => download("jpg")}><Download size={17}/>Stiahnuť JPG</button>
    </div>
    {failed && <p role="alert" className="error">QR kód sa nepodarilo uložiť. Skús druhý formát.</p>}
  </dialog>;
}
