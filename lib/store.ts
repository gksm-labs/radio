import { randomBytes } from "node:crypto";
import type { D1Database } from "@cloudflare/workers-types";
import { historySize, type Action, type Broadcast, type Item, type Receipt, type Snapshot, type State } from "./queue";

export class InputError extends Error {
  constructor(message: string, public status = 400, public priorReceipt?: string) {
    super(message);
  }
}

const transitions: Partial<Record<State, Partial<Record<Action["op"], State>>>> = {
  pending: { approve: "ready", reject: "rejected" },
  ready: { play: "playing", reject: "rejected", skip: "skipped" },
  playing: { finish: "played", skip: "skipped" },
  rejected: { restore: "pending" }, skipped: { restore: "pending" }
};

type Row = Record<string, unknown>;
// Check inside the write so simultaneous submissions cannot claim the last slot twice.
const room = "(SELECT count(*) FROM requests WHERE state IN ('pending','ready','playing')) < 500";
const full = "Poradie je plné. Skús to znova, keď sa uvoľní miesto.";
const track = (row: Row): Item["track"] => JSON.parse(String(row.track));
const time = (value: unknown) => value === null ? null : Number(value);
function receipt(row: Row): Receipt {
  return {
    state: row.state as State, track: track(row), created: Number(row.created),
    started: time(row.started), finished: time(row.finished)
  };
}

export class Store {
  constructor(private db: D1Database) {}

  async add(data: Pick<Item, "track" | "message" | "recipient">, nonce: string) {
    const now = Date.now();
    // Test intake and insert in one statement. A retry can recover the original even after closing.
    const [, existing] = await this.db.batch<Row>([
      this.db.prepare(`INSERT INTO requests(receipt, nonce, track, recipient, message, created, updated)
        SELECT ?, ?, ?, ?, ?, ?, ? FROM station WHERE open=1 AND ${room} ON CONFLICT(nonce) DO NOTHING`)
        .bind(randomBytes(24).toString("hex"), nonce, JSON.stringify(data.track), data.recipient, data.message, now, now),
      this.db.prepare(`SELECT open, receipt, track, recipient, message
        FROM station LEFT JOIN requests ON nonce=?`).bind(nonce)
    ]);
    const row = existing.results[0];
    if (!row?.receipt) throw new InputError(row?.open ? full : "Rádio už neprijíma žiadosti.", 409);
    const prior = track(row);
    if (row.recipient !== data.recipient || row.message !== data.message ||
        prior.url !== data.track.url || prior.title !== data.track.title || prior.artist !== data.track.artist) {
      throw new InputError("Pôvodnú žiadosť sme už prijali. Ak chceš poslať aj upravenú verziu ako novú žiadosť, odošli ju znova.", 409, String(row.receipt));
    }
    return String(row.receipt);
  }

  async status(ids: string[]): Promise<(Receipt | null)[]> {
    if (!ids.length) return [];
    const { results } = await this.db.prepare(`SELECT receipt, state, track, created, started, finished
      FROM requests WHERE receipt IN (${ids.map(() => "?").join(",")})`).bind(...ids).all();
    const byId = new Map(results.map(row => [row.receipt, receipt(row)]));
    return ids.map(id => byId.get(id) ?? null);
  }

  async snapshot(historyPage?: number): Promise<Snapshot> {
    const select = `SELECT id, state, track, recipient, message, hidden, created, updated, started, finished,
      EXISTS (SELECT 1 FROM requests other WHERE json_extract(other.track, '$.key')=json_extract(r.track, '$.key')
        AND other.id <> r.id) AS duplicate FROM requests r`;
    const archive = `state IN ('played', 'skipped', 'rejected')`;
    const queries = [
      this.db.prepare(`SELECT open, version, (SELECT count(*) FROM requests WHERE ${archive}) AS size FROM station`),
      this.db.prepare(`${select} WHERE state IN ('pending','ready','playing') ORDER BY coalesce(position,id)`)
    ];
    if (historyPage !== undefined) {
      queries.push(this.db.prepare(`${select} WHERE ${archive} ORDER BY updated DESC, id DESC LIMIT ? OFFSET ?`)
        .bind(historySize, historyPage * historySize));
    }
    const [station, live, history] = await this.db.batch<Row>(queries);
    const {open, version, size} = station.results[0];
    return {
      open: Boolean(open), version: Number(version), historyCount: Number(size),
      items: live.results.concat(history?.results ?? []).map(row => ({
        ...receipt(row), id: Number(row.id), recipient: String(row.recipient), message: String(row.message),
        hidden: Boolean(row.hidden), updated: Number(row.updated), duplicate: Boolean(row.duplicate)
      }))
    };
  }

  async broadcast(): Promise<Broadcast> {
    const [station, current, recent] = await this.db.batch<Row>([
      this.db.prepare("SELECT open FROM station"),
      this.db.prepare("SELECT track, started FROM requests WHERE state='playing'"),
      this.db.prepare("SELECT track, finished FROM requests WHERE state='played' ORDER BY finished DESC, id DESC LIMIT 5")
    ]);
    const playing = current.results[0];
    return {
      open: Boolean(station.results[0].open),
      now: playing ? {track: track(playing), started: time(playing.started)} : null,
      recent: recent.results.map(row => ({track: track(row), finished: Number(row.finished)}))
    };
  }

  async update({ op, id, version }: Action) {
    const conflict = new InputError("Poradie sa zmenilo. Skontroluj ho a zopakuj akciu.", 409);
    if (op === "open" || op === "close") {
      const result = await this.db.prepare("UPDATE station SET open=?, version=version+1 WHERE version=?")
        .bind(Number(op === "open"), version).run();
      if (!result.meta.changes) throw conflict;
      return;
    }
    if (!id) throw new InputError("Žiadosť sa nenašla.", 404);
    const row = await this.db.prepare(`SELECT state, coalesce(position,r.id) AS pos, version,
      EXISTS(SELECT 1 FROM requests WHERE state='playing') AS playing
      FROM requests r CROSS JOIN station WHERE r.id=?`)
      .bind(id).first<{state: State; pos: number; version: number; playing: number}>();
    if (!row) throw new InputError("Žiadosť sa nenašla.", 404);
    if (row.version !== version) throw conflict;

    // D1 batches are atomic. Only the winner of the version check owns this marker;
    // a stale batch must not execute even when its expected version is off by just one.
    const marker = crypto.randomUUID();
    const guard = " AND (SELECT last_action FROM station)=?";
    const capacity = op === "restore" ? ` AND ${room}` : "";
    const queries = [this.db.prepare("UPDATE station SET version=version+1,last_action=? WHERE version=?" + capacity)
      .bind(marker, version)];
    if (op === "hide") {
      queries.push(this.db.prepare("UPDATE requests SET hidden=1-hidden WHERE id=?" + guard).bind(id, marker));
    } else if (op === "up" || op === "down") {
      if (row.state !== "ready") throw new InputError("Skladbu nemožno presunúť.");
      const direction = op === "up" ? "<" : ">";
      const other = await this.db.prepare(`SELECT id, coalesce(position,id) AS pos FROM requests
        WHERE state='ready' AND coalesce(position,id) ${direction} ? ORDER BY pos ${op === "up" ? "DESC" : "ASC"} LIMIT 1`)
        .bind(row.pos).first<{id: number; pos: number}>();
      if (!other) throw new InputError("Skladbu nemožno presunúť.");
      const move = this.db.prepare("UPDATE requests SET position=? WHERE id=?" + guard);
      queries.push(move.bind(other.pos, id, marker), move.bind(row.pos, other.id, marker));
    } else {
      const state = transitions[row.state]?.[op];
      if (!state) throw new InputError("Neplatná zmena stavu.", 409);
      if (state === "playing" && row.playing) throw new InputError("Najprv ukonči aktuálnu skladbu.", 409);
      const now = Date.now();
      const finished = ["played","skipped","rejected"].includes(state) ? now : null;
      queries.push(this.db.prepare(`UPDATE requests SET state=?, updated=?, finished=?,
        started=CASE ? WHEN 'playing' THEN ? WHEN 'pending' THEN NULL ELSE started END WHERE id=?` + guard)
        .bind(state, now, finished, state, now, id, marker));
    }
    if (op === "restore") queries.push(this.db.prepare("SELECT version FROM station"));
    const [claim, , station] = await this.db.batch<Row>(queries);
    if (!claim.meta.changes) {
      if (op === "restore" && station.results[0].version === version) throw new InputError(full, 409);
      throw conflict;
    }
  }
}
