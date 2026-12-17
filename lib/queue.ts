import type { Track } from "./music";

export const labels = {
  pending: "Čaká na schválenie", ready: "V poradí", playing: "Práve hrá",
  played: "Odohrané", rejected: "Nezaradené", skipped: "Preskočené"
};
export type State = keyof typeof labels;
export type Item = {
  id: number;
  state: State;
  track: Track;
  recipient: string;
  message: string;
  hidden: boolean;
  duplicate: boolean;
  created: number;
  updated: number;
  started: number | null;
  finished: number | null;
};
export type Receipt = Pick<Item, "state" | "track" | "created" | "started" | "finished">;
export const historySize = 25;
export type Snapshot = { version: number; open: boolean; items: Item[]; historyCount: number };
export type Broadcast = {
  open: boolean;
  now: { track: Track; started: number | null } | null;
  recent: { track: Track; finished: number }[];
};
export const operations = ["approve", "reject", "play", "finish", "skip", "up", "down", "hide", "restore", "open", "close"] as const;
export type Operation = typeof operations[number];
export type Action = { op: Operation; id?: number; version: number };
