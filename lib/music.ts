export type Track = {
  key: string;
  source: "YouTube Music" | "YouTube" | "Spotify" | "Ručne";
  title: string;
  artist: string;
  url: string;
  duration?: string;
  image?: string;
  explicit?: boolean;
};

export function parseLink(text: string): Track | null {
  let url: URL;
  try { url = new URL(text.trim()); } catch { return null; }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port) return null;
  const { hostname, pathname } = url;
  const base = { title: "", artist: "" };
  if (hostname === "open.spotify.com") {
    const id = pathname.match(/^\/(?:intl-[\w-]+\/)?track\/([a-zA-Z0-9]{22})\/?$/)?.[1];
    return id ? { ...base, key: `sp:${id}`, source: "Spotify", url: `https://open.spotify.com/track/${id}` } : null;
  }
  const music = hostname === "music.youtube.com";
  let id;
  if (hostname === "youtu.be") id = pathname.split("/")[1];
  else if (music || ["www.youtube.com", "youtube.com", "m.youtube.com"].includes(hostname)) {
    id = pathname === "/watch" ? url.searchParams.get("v") : pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)\/?$/)?.[1];
  }
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  return {
    ...base, key: `yt:${id}`, source: music ? "YouTube Music" : "YouTube",
    url: `https://${music ? "music" : "www"}.youtube.com/watch?v=${id}`,
    image: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`
  };
}

export function normalized(value: string) {
  return value.trim().normalize("NFC").toLowerCase().replace(/\s+/g, " ");
}
