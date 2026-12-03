import type { ClientLadder } from "../../src/lib/placar/degrau";
import type { Tier } from "../../src/lib/placar/types";

/** Ladder mínimo: só o que `ladderRate` lê (leitura atual, próximo degrau e o topo). */
export const lad = (now: number | null, next: { tier: Tier; limit: number } | null, top = 10) =>
  ({ read: now === null ? null : { value: now }, next, steps: [{ tier: "ouro", limit: top }] }) as unknown as ClientLadder;
