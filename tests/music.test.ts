import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLink } from "../lib/music";
import { lookup } from "../lib/search";

test("shared links identify the same video without tracking or playlist parameters", () => {
  const first = parseLink("https://youtu.be/jNQXAC9IVRw?si=secret");
  assert.equal(first?.url, "https://www.youtube.com/watch?v=jNQXAC9IVRw");
  assert.equal(parseLink("https://music.youtube.com/watch?v=jNQXAC9IVRw&list=test")?.key, first?.key);
  assert.equal(parseLink("https://open.spotify.com/intl-sk/track/2FRnf9qhLbvw8fu4IBXx78?si=test")?.url,
    "https://open.spotify.com/track/2FRnf9qhLbvw8fu4IBXx78");
});

test("reject lookalikes, channel and playlist links", () => {
  for (const url of ["https://youtube.com.example.org/watch?v=jNQXAC9IVRw", "https://www.youtube.com/@hello", "https://open.spotify.com/playlist/2FRnf9qhLbvw8fu4IBXx78"]) {
    assert.equal(parseLink(url), null);
  }
});

test("YouTube works when Music has no matches or stalls", async () => {
  const videos = [parseLink("https://youtu.be/jNQXAC9IVRw")!];
  assert.deepEqual(await lookup(async () => [], async () => videos, 20), videos);
  assert.deepEqual(await lookup(() => new Promise(() => {}), async () => videos, 20), videos);
  await assert.rejects(lookup(async () => { throw Error(); }, () => new Promise(() => {}), 20));
});
