import type { LiveState, ParticipantState } from "@/lib/schemas";
import type { ApiError } from "@/lib/api/errors";

/** Who is listening: the presenter (admin token) or a phone (participant token). */
export type Channel = { kind: "presenter"; sessionId: string } | { kind: "participant"; sessionId: string };

export type StateFor<C extends Channel> = C["kind"] extends "presenter" ? LiveState : ParticipantState;

export interface Subscription {
  /** Fetch now (e.g. right after the presenter pressed a key) instead of waiting for the next tick. */
  refresh(): void;
  close(): void;
}

export interface SubscribeHandlers<S> {
  onState(state: S): void;
  onError?(error: ApiError): void;
  /** true = connected and receiving, false = retrying */
  onConnectionChange?(online: boolean): void;
}

export interface RealtimeDriver {
  name: "poll" | "ws";
  subscribe<C extends Channel>(channel: C, handlers: SubscribeHandlers<StateFor<C>>): Subscription;
}
