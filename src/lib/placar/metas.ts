/**
 * Meta automática pela escada (docs/placar-benchmark.md, "A escada").
 *
 * Todo dia 1 (cron) a meta de volume do cliente com `meta_auto` e verba prevista
 * vira verba ÷ custo-alvo do próximo degrau (ou verba × retorno-alvo, no
 * e-commerce). O alvo é o degrau acima do atual; quem está em Ouro mantém o
 * custo de Ouro e é cobrado em volume. Só roda no servidor.
 */
import { buildLadder, fmtRead, type ClientLadder } from "./degrau";
import { byClient } from "./jogo";
import { ladderRate } from "./regua";
import { addWeeks, lastClosedWeek } from "./score";
import type { PlacarStore } from "./store";
import type { PlacarClient } from "./types";

const nf = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

export interface MetaChange {
  client: string;
  name: string;
  from: number | null;
  to: number;
  target: string;
  note: string;
}

export function autoMetaFor(c: PlacarClient, l: ClientLadder | undefined): MetaChange | null {
  if (!c.meta_auto || !c.active || c.kind !== "resultado" || !c.result_kind) return null;
  const budget = Number(c.budget);
  if (!(budget > 0) || !l) return null;
  const roas = c.result_kind === "venda";
  const r = ladderRate(l, roas);
  if (!r) return null;
  const { target: tg, now, stretch } = r;
  const to = Math.max(1, Math.round(budget * r.rate));
  const alvo = fmtRead(roas ? "roas" : "custo", tg.limit);
  const atual = now === null ? "" : fmtRead(roas ? "roas" : "custo", now);
  const note = stretch
    ? `Meta automática: já faz ${atual} com a verba de R$ ${nf.format(budget)}, meta 10% acima do que faz hoje`
    : roas
      ? `Meta automática: verba R$ ${nf.format(budget)} × retorno-alvo ${alvo} (${tg.tier})`
      : `Meta automática: verba R$ ${nf.format(budget)} ÷ custo-alvo ${alvo} (${tg.tier})`;
  return { client: c.id, name: c.name, from: c.meta_value, to, target: stretch ? `hoje ${atual} +10%` : `${tg.tier} ${alvo}`, note };
}

export interface MetasResult {
  week: string;
  changed: MetaChange[];
  skipped: string[];
}

/** Recalcula e grava a meta dos clientes com meta automática. `dry` só calcula. */
export async function refreshAutoMetas(store: PlacarStore, dry = false): Promise<MetasResult> {
  const week = lastClosedWeek();
  const [clients, entries, benchmarks] = await Promise.all([
    store.listClients(),
    store.listEntries(addWeeks(week, -16)),
    store.listBenchmarks(),
  ]);
  const ladder = buildLadder(clients, byClient(entries), benchmarks, week);
  const changed: MetaChange[] = [];
  const skipped: string[] = [];
  const stamp = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  for (const c of clients) {
    if (!c.meta_auto) continue;
    const m = autoMetaFor(c, ladder.get(c.id));
    if (!m) {
      skipped.push(c.id);
      continue;
    }
    changed.push(m);
    if (dry) continue;
    await writeMeta(store, c, m, stamp);
  }
  return { week, changed, skipped };
}

async function writeMeta(store: PlacarStore, c: PlacarClient, m: MetaChange, stamp: string) {
  await store.updateClient(c.id, {
    meta_value: m.to,
    meta_period: "mes",
    meta_mode: c.result_kind === "venda" && c.meta_mode === "taxa" ? "taxa" : "soma",
    meta_note: `${m.note}, ${stamp}`,
    meta_review: false,
    updated_at: new Date().toISOString(),
  });
}

/**
 * Recalcula agora a meta de um cliente pela régua, com a verba que está na ficha.
 * É o que roda quando o dono ajusta a verba a partir do pedido do cliente
 * (docs/placar-pedido-cliente.md): o pedido não vira meta, a verba é o botão.
 */
export async function autoMetaNow(store: PlacarStore, clientId: string): Promise<MetaChange | null> {
  const week = lastClosedWeek();
  const [clients, entries, benchmarks] = await Promise.all([
    store.listClients(),
    store.listEntries(addWeeks(week, -16)),
    store.listBenchmarks(),
  ]);
  const c = clients.find((x) => x.id === clientId);
  if (!c) return null;
  const ladder = buildLadder(clients, byClient(entries), benchmarks, week);
  const m = autoMetaFor(c, ladder.get(c.id));
  if (!m) return null;
  await writeMeta(store, c, m, new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }));
  return m;
}
