import { z } from "zod";
import { normalized, parseLink, type Track } from "./music";
import { InputError, type Store } from "./store";

const clean = (s: string) => s.toWellFormed();
const form = z.object({
  nonce: z.uuid(), token: z.string().min(1).max(2048),
  recipient: z.string().trim().max(60).transform(clean), message: z.string().trim().max(180).transform(clean),
  track: z.object({
    title: z.string().trim().min(1).max(200).transform(clean), artist: z.string().trim().max(200).transform(clean),
    url: z.string().max(1024), duration: z.string().regex(/^\d{1,3}(:\d\d){1,2}$/).optional(),
    explicit: z.boolean().optional(), image: z.string().max(1024).optional()
  })
});

export async function submit(db: Store, body: unknown, verify: (token: string) => Promise<boolean>) {
  const result = form.safeParse(body);
  if (!result.success) throw new InputError("Skontroluj názov, interpreta a dĺžku venovania.");
  const { track, recipient, message, nonce, token } = result.data;
  const { title, artist, url } = track;
  let saved: Track;
  if (url) {
    const link = parseLink(url);
    if (!link) throw new InputError("Tento odkaz nepodporujeme.");
    saved = { ...link, title, artist, duration: track.duration, explicit: track.explicit };
    if (track.image && /^https:\/\/(?:i\.ytimg\.com|(?:lh3|yt3)\.googleusercontent\.com|i\.scdn\.co|image-cdn-[a-z]+\.spotifycdn\.com)\//.test(track.image)) {
      saved.image = track.image;
    }
  } else {
    if (!artist) throw new InputError("Doplň interpreta.");
    saved = { title, artist, url: "", key: `manual:${normalized(artist)}:${normalized(title)}`, source: "Ručne" };
  }
  if (!await verify(token)) throw new InputError("Overenie neprešlo. Skús žiadosť odoslať znova.", 403);
  return db.add({ track: saved, recipient, message }, nonce);
}
