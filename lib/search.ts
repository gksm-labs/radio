import { Innertube, YTNodes } from "youtubei.js/cf-worker";
import { normalized, parseLink, type Track } from "./music";

function youtube() {
  return Innertube.create({
    retrieve_player: false, generate_session_locally: true, location: "SK",
    fetch: (url, init) => fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(3200) })
  });
}

async function songs(client: Innertube, q: string): Promise<Track[]> {
  const results = await client.music.search(q, { type: "song" });
  const shelf = results.songs ?? results.contents?.firstOfType(YTNodes.MusicShelf);
  return (shelf?.contents ?? []).slice(0, 8).flatMap(item => {
    const track = parseLink(`https://music.youtube.com/watch?v=${item.id}`);
    if (!track || !item.title) return [];
    return [{
      ...track, title: item.title, artist: item.artists?.map(a => a.name).join(", ") || "",
      duration: item.duration?.text, image: item.thumbnails?.at(-1)?.url || track.image,
      explicit: item.badges?.some(b => b.is(YTNodes.MusicInlineBadge) && b.icon_type === "MUSIC_EXPLICIT_BADGE")
    }];
  });
}

async function videos(client: Innertube, q: string): Promise<Track[]> {
  const results = await client.search(q, { type: "video" });
  return results.videos.filterType(YTNodes.Video).slice(0, 8).flatMap(item => {
    const track = parseLink(`https://www.youtube.com/watch?v=${item.id}`);
    if (!track) return [];
    return [{ ...track, title: item.title.toString(), artist: item.author.name, duration: item.duration?.text }];
  });
}

type Provider = () => Promise<Track[]>;
async function limited(provider: Provider, timeout: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([provider(), new Promise<Track[]>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Timeout")), timeout);
    })]);
  } finally { clearTimeout(timer); }
}

export async function lookup(primary: Provider, fallback: Provider, timeout = 1900) {
  const first = await limited(primary, timeout).catch(() => []);
  return first.length ? first : limited(fallback, timeout);
}

async function preview(track: Track): Promise<Track[]> {
  const spotify = track.source === "Spotify";
  const remote = new URL(spotify ? "https://open.spotify.com/oembed" : "https://www.youtube.com/oembed");
  remote.searchParams.set("url", track.url.replace("music.youtube.com", "www.youtube.com"));
  remote.searchParams.set("format", "json");
  const result = await fetch(remote, { signal: AbortSignal.timeout(2400) });
  if (!result.ok) throw Error("No preview");
  const info = await result.json();
  return [{ ...track, title: info.title || "", artist: info.author_name || "", image: info.thumbnail_url || track.image }];
}

// Workers may reuse an isolate, but pending fetches and their clients belong to one request.
const recent = new Map<string, { expires: number; tracks: Track[] }>();
export async function search(query: string, videoOnly = false) {
  const link = parseLink(query);
  const q = normalized(query);
  const key = link?.url ?? `${videoOnly}:${q}`;
  const found = recent.get(key);
  if (found && found.expires > Date.now()) return found.tracks;
  let tracks: Track[];
  if (link) {
    tracks = await preview(link);
  } else {
    const client = await youtube();
    const video = () => videos(client, q);
    tracks = videoOnly ? await limited(video, 2600) : await lookup(() => songs(client, q), video);
  }
  if (recent.size >= 300) recent.delete(recent.keys().next().value!);
  if (tracks.length) recent.set(key, { expires: Date.now() + 300_000, tracks });
  return tracks;
}
