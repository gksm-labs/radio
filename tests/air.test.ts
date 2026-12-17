import { test } from "node:test";
import assert from "node:assert/strict";
import { database, newStore } from "./database";
import { Store } from "../lib/store";
import { submit } from "../lib/submission";

const yes = async () => true;
function request(title = "Last Christmas") {
  return { track: { title, artist: "Wham!", url: "" }, recipient: "4.B", message: "Veselé Vianoce!",
    token: "example", nonce: crypto.randomUUID() };
}

test("play and finish record timestamps that later actions never rewrite", async t => {
  const db = await newStore(t);
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  let version = 0;
  const act = (op: "approve"|"play"|"finish"|"skip"|"restore"|"hide"|"up", id: number) => {
    now += 1000;
    return db.update({ op, id, version: version++ });
  };
  const receipt = await submit(db, request(), yes);
  await submit(db, request("Iná pieseň"), yes);
  await act("approve", 1);
  const approved = (await db.snapshot()).items.find(i => i.id === 1)!;
  assert.equal(approved.started, null);
  assert.equal(approved.finished, null);

  await act("play", 1);
  const playing = (await db.snapshot()).items.find(i => i.id === 1)!;
  assert.ok(playing.started! > 0);
  assert.equal(playing.finished, null);

  await act("finish", 1);
  const played = (await db.snapshot(0)).items.find(i => i.id === 1)!;
  assert.ok(played.finished! >= played.started!);

  await act("hide", 1);
  await submit(db, request("Tretia pieseň"), yes);
  await act("approve", 2);
  await act("approve", 3);
  await act("up", 3);
  const after = (await db.snapshot(0)).items.find(i => i.id === 1)!;
  assert.equal(after.finished, played.finished);
  assert.equal(after.started, played.started);

  const status = (await db.status([receipt]))[0]!;
  assert.equal(status.finished, played.finished);
  assert.equal(status.started, played.started);
  assert.ok(!JSON.stringify(status).includes("Veselé Vianoce!"));
  assert.ok(!JSON.stringify(status).includes("4.B"));

  await act("play", 2);
  await act("skip", 2);
  const skipped = (await db.snapshot(0)).items.find(i => i.id === 2)!;
  assert.ok(skipped.finished! > 0);
  await act("restore", 2);
  const restored = (await db.snapshot()).items.find(i => i.id === 2)!;
  assert.equal(restored.finished, null, "a restored song is no longer played");
  await act("approve", 2);
  await act("play", 2);
  const replayed = (await db.snapshot()).items.find(i => i.id === 2)!;
  assert.ok(replayed.started! > skipped.finished!, "a replay gets a fresh start time");
  assert.equal(replayed.finished, null);
});

test("a fresh Worker can read earlier D1 rows with unknown start times", async t => {
  const binding = await database(t);
  await binding.prepare(`INSERT INTO requests(receipt,nonce,track,recipient,message,state,created,updated,finished)
    VALUES ('r','n','{"title":"Stará","artist":"Interpret","url":""}','','','played',1000,2000,2000)`).run();
  await submit(new Store(binding), request(), yes);
  const db = new Store(binding);
  const items = (await db.snapshot(0)).items;
  const legacy = items.find(i => i.id === 1)!;
  assert.equal(legacy.finished, 2000);
  assert.equal(legacy.started, null);
  const pending = items.find(i => i.id === 2)!;
  assert.equal(pending.finished, null);
  await db.update({ op: "approve", id: 2, version: 0 });
  await db.update({ op: "play", id: 2, version: 1 });
  assert.ok((await db.snapshot()).items.find(i => i.id === 2)!.started! > 0);
});

test("public broadcast shows only what is on air and what was played, without dedications", async t => {
  const db = await newStore(t);
  const receipt = await submit(db, request("Čakajúca"), yes);
  await submit(db, request("Zamietnutá"), yes);
  await submit(db, request("Prvá odohraná"), yes);
  await submit(db, request("Druhá odohraná"), yes);
  await submit(db, request("Práve hrá"), yes);
  await submit(db, request("V poradí"), yes);
  const act = (op: "approve"|"play"|"finish"|"reject", id: number, version: number) => db.update({op, id, version});
  await act("reject", 2, 0);
  for (const id of [3,4,5,6]) await act("approve", id, id - 2);
  await act("play", 3, 5); await act("finish", 3, 6);
  await act("play", 4, 7); await act("finish", 4, 8);
  await act("play", 5, 9);

  const broadcast = await db.broadcast();
  assert.equal(broadcast.open, true);
  assert.equal(broadcast.now?.track.title, "Práve hrá");
  assert.ok(broadcast.now!.started! > 0);
  assert.deepEqual(broadcast.recent.map(r => r.track.title), ["Druhá odohraná", "Prvá odohraná"]);
  assert.ok(broadcast.recent.every(r => r.finished > 0));
  const json = JSON.stringify(broadcast);
  for (const secret of ["Veselé Vianoce!", "4.B", receipt, "Zamietnutá", "Čakajúca", "V poradí"]) {
    assert.ok(!json.includes(secret), `public payload must not contain ${secret}`);
  }
});

test("broadcast history is bounded to five songs and survives an empty station", async t => {
  const db = await newStore(t);
  assert.deepEqual(await db.broadcast(), { open: true, now: null, recent: [] });
  for (let i = 0; i < 7; i++) {
    await submit(db, request(`Skladba ${i}`), yes);
    await db.update({op:"approve", id:i+1, version:i*3});
    await db.update({op:"play", id:i+1, version:i*3+1});
    await db.update({op:"finish", id:i+1, version:i*3+2});
  }
  const broadcast = await db.broadcast();
  assert.equal(broadcast.now, null);
  assert.equal(broadcast.recent.length, 5);
  assert.deepEqual(broadcast.recent.map(r => r.track.title), ["Skladba 6","Skladba 5","Skladba 4","Skladba 3","Skladba 2"]);
});

test("when formats air times in Slovak and stays silent for unknown legacy times", async t => {
  const { when } = await import("../lib/time");
  assert.equal(when(null), "");
  const today = new Date(2026, 11, 2, 14, 32);
  t.mock.method(Date, "now", () => today.getTime());
  assert.equal(when(today.getTime()), "dnes o 14:32");
  assert.equal(when(today.getTime(), "since"), "od 14:32");
  const past = new Date(2026, 11, 1, 9, 5).getTime();
  assert.match(when(past), /^1\.\s?12\.\s?o\s?09:05$/);
  assert.equal(when(new Date(2026, 11, 1, 23, 59).getTime(), "since"), "od 23:59 (1. 12.)");
  assert.equal(when(null, "since"), "");
  for (const invalid of [NaN, Infinity, -Infinity, 8.65e15]) {
    assert.equal(when(invalid), "", `invalid timestamp ${invalid} must not crash rendering`);
  }
});
