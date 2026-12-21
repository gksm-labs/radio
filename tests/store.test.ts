import { test } from "node:test";
import assert from "node:assert/strict";
import { database, newStore } from "./database";
import { Store } from "../lib/store";
import { submit } from "../lib/submission";

function request(title = "Last Christmas") {
  return { track: { title, artist: "Wham!", url: "" }, recipient: "4.B", message: "Veselé Vianoce!",
    token: "example", nonce: crypto.randomUUID() };
}
const yes = async () => true;
test("active capacity is atomic, keeps retries and allows new songs after moderation", async t => {
  const binding = await database(t);
  const db = new Store(binding);
  const original = request();
  const receipt = await submit(db, original, yes);
  await binding.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<498)
    INSERT INTO requests(receipt, nonce, track, recipient, message, created, updated)
    SELECT 'r'||i,'n'||i,'{}','','',1,1 FROM n`).run();
  const results = await Promise.allSettled([submit(db,request("A"),yes),submit(db,request("B"),yes)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(await submit(db,original,yes),receipt);
  await db.update({op:"reject",id:2,version:0});
  await submit(db,request("C"),yes);
  await assert.rejects(db.update({op:"restore",id:2,version:1}), {status:409});
  await db.update({op:"reject",id:3,version:1});
  await db.update({op:"restore",id:2,version:2});
  await assert.rejects(submit(db,request("D"),yes),{status:409});
  assert.equal((await db.snapshot()).items.length,500);
});
test("concurrent restores report a version conflict rather than capacity exhaustion", async t => {
  const db = await newStore(t);
  await submit(db,request("A"),yes);
  await submit(db,request("B"),yes);
  await db.update({op:"reject",id:1,version:0});
  await db.update({op:"reject",id:2,version:1});
  const results = await Promise.allSettled([1,2].map(id => db.update({op:"restore",id,version:2})));
  const rejected = results.filter(r => r.status === "rejected");
  assert.equal(rejected.length,1);
  assert.match(rejected[0].reason.message, /Poradie sa zmenilo/);
});

test("changed drafts never resolve silently to the original receipt", async t => {
  const db = await newStore(t);
  const original = request();
  await submit(db, original, yes);
  await assert.rejects(submit(db, { ...original, message: "Nový text" }, yes), { status: 409 });
  assert.equal((await db.snapshot()).items.length, 1);
});

test("malformed Unicode in a manual title cannot crash studio rendering", async t => {
  const db = await newStore(t);
  await submit(db, request("Pieseň \ud83c"), yes);
  const {items} = await db.snapshot();
  assert.doesNotThrow(() => encodeURIComponent(items[0].track.title));
});

test("history is only loaded on demand, in bounded pages without losing duplicate indicators", async t => {
  const db = await newStore(t);
  for (let i=0; i<26; i++) {
    await submit(db, request(), yes);
    await db.update({op:"reject", id:i+1, version:i});
  }
  await submit(db, request(), yes);
  const live = await db.snapshot();
  assert.equal(live.items.length, 1);
  assert.equal(live.items[0].duplicate, true);
  assert.equal(live.historyCount, 26);
  assert.equal((await db.snapshot(0)).items.length, 26);
  assert.deepEqual((await db.snapshot(1)).items.map(i=>i.id), [27,1]);
});
test("failed challenges never insert a request, nor do forged links", async t => {
  const db = await newStore(t);
  await assert.rejects(submit(db, request(), async () => false));
  const bad = request();
  bad.track.url = "https://example.org";
  await assert.rejects(submit(db, bad, yes));
  assert.equal((await db.snapshot()).items.length, 0);
});

test("retries are idempotent and only the owner can check the status", async t => {
  const db = await newStore(t);
  const a = request();
  const [receipt, retry] = await Promise.all([submit(db, a, yes), submit(db, a, yes)]);
  assert.equal(retry, receipt);
  await submit(db, { ...request(), message: "Ahoj!" }, yes);
  const { items } = await db.snapshot();
  assert.deepEqual(items.map(i => i.message), ["Veselé Vianoce!", "Ahoj!"]);
  assert.equal(items[0].track.key, items[1].track.key);
  assert.deepEqual((await db.status([receipt,"1",receipt])).map(row=>row?.state), ["pending",undefined,"pending"]);
  assert.ok(!JSON.stringify(items).includes(receipt));
});

test("order follows arrival, can be changed, and two operators cannot both start playback", async t => {
  const db = await newStore(t);
  const receipt = await submit(db, request("A"), yes);
  await submit(db, request("B"), yes);
  await db.update({ version: 0, id: 2, op: "approve" });
  await db.update({ version: 1, id: 1, op: "approve" });
  assert.deepEqual((await db.snapshot()).items.map(i => i.id), [1, 2]);
  await db.update({ version: 2, id: 2, op: "up" });
  assert.deepEqual((await db.snapshot()).items.map(i => i.id), [2, 1]);
  const race = await Promise.allSettled([1,2].map(id=>db.update({version:3, id, op:"play"})));
  assert.equal(race.filter(result=>result.status==="fulfilled").length, 1);
  const playing = (await db.snapshot()).items.filter(i => i.state === "playing");
  assert.equal(playing.length, 1);
  await assert.rejects(db.update({ version: 4, id: 3-playing[0].id, op: "play" }), {status:409});
  await db.update({ version: 4, id: playing[0].id, op: "skip" });
  await db.update({ version: 5, id: 1, op: "hide" });
  assert.ok((await db.snapshot(0)).items.find(i => i.id === 1)?.hidden);
  assert.equal((await db.status([receipt]))[0]?.state, playing[0].id === 1 ? "skipped" : "ready");
});

test("closed intake blocks new writes but not retries or moderation", async t => {
  const db = await newStore(t);
  const original = request();
  const receipt = await submit(db, original, yes);
  await db.update({ op: "close", version: 0 });
  assert.equal(await submit(db, original, yes), receipt);
  await assert.rejects(submit(db, request(), yes));
  await db.update({ op: "reject", id: 1, version: 1 });
  assert.equal((await db.status([receipt]))[0]?.state, "rejected");
});
