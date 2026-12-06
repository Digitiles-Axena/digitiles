/**
 * Minimal explicit state machine: allowed transitions + who may trigger each.
 * Every successful transition yields an audit entry (Section 7).
 */
export type Actor = 'customer' | 'partner' | 'professional' | 'admin' | 'transport' | 'system';

export interface Transition<S extends string> {
  from: S;
  to: S;
  actors: Actor[];
  event: string;
}

export interface Machine<S extends string> {
  name: string;
  states: readonly S[];
  transitions: Transition<S>[];
  can(from: S, to: S, actor: Actor): boolean;
  next(from: S, actor: Actor): S[];
  transition(
    from: S,
    to: S,
    actor: Actor,
    meta: { actorId: string; actorName: string; objectId: string; detail?: string },
  ): {
    state: S;
    audit: {
      action: string;
      objectType: string;
      objectId: string;
      actorId: string;
      actorName: string;
      detail: string;
    };
  };
}

export class TransitionError extends Error {
  constructor(
    public machine: string,
    public from: string,
    public to: string,
    public actor: Actor,
  ) {
    super(`${machine}: ${actor} may not move ${from} → ${to}`);
  }
}

export function createMachine<S extends string>(
  name: string,
  states: readonly S[],
  transitions: Transition<S>[],
): Machine<S> {
  const find = (from: S, to: S) => transitions.find((t) => t.from === from && t.to === to);
  return {
    name,
    states,
    transitions,
    can: (from, to, actor) => !!find(from, to)?.actors.includes(actor),
    next: (from, actor) =>
      transitions.filter((t) => t.from === from && t.actors.includes(actor)).map((t) => t.to),
    transition(from, to, actor, meta) {
      const t = find(from, to);
      if (!t || !t.actors.includes(actor)) throw new TransitionError(name, from, to, actor);
      return {
        state: to,
        audit: {
          action: `${name}.${t.event}`,
          objectType: name,
          objectId: meta.objectId,
          actorId: meta.actorId,
          actorName: meta.actorName,
          detail: meta.detail ?? `${from} → ${to}`,
        },
      };
    },
  };
}
