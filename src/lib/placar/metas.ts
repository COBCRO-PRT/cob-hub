/**
 * Meta automática pela escada (docs/placar-benchmark.md, "A escada").
 *
 * Todo dia 1 (cron) a meta de volume do cliente com `meta_auto` e verba prevista
 * vira verba ÷ custo-alvo do próximo degrau (ou verba × retorno-alvo, no
 * e-commerce). O alvo é o degrau acima do atual; quem está em Ouro mantém o
 * custo de Ouro e é cobrado em volume. A meta final é a maior entre essa régua e
 * 120% do entregue nas últimas 4 semanas, proporcional aos dias de atendimento
 * (regua.ts). Só roda no servidor.
 */
import { buildLadder, fmtRead, type ClientLadder } from "./degrau";
import { byClient } from "./jogo";
import { currentMonth } from "./pedido-shared";
import { baseWeek, challengeGoal, ladderRate, serviceDays } from "./regua";
import { addWeeks, lastClosedWeek, scoreFor, weekLabel } from "./score";
import type { PlacarStore } from "./store";
import type { PlacarClient, PlacarEntry, PlacarPedido } from "./types";

const nf = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

export interface MetaChange {
  client: string;
  name: string;
  from: number | null;
  to: number;
  target: string;
  note: string;
  /** Semana base usada na janela de 4 semanas. */
  week: string;
  /** Meta pela régua (verba × taxa), antes do piso e dos dias. */
  regua: number;
  /** 120% do entregue nas 4 semanas; nulo quando não há leitura ou a meta é em taxa. */
  floor: number | null;
  /** A régua passou do dobro do entregue: conferir a verba do placar contra o gasto real. */
  review: boolean;
}

export interface MetaContext {
  /** Semana base da janela de 4 semanas (a última fechada, ou a anterior aos eventos no e-commerce). */
  week: string;
  /** Lançamentos do cliente. */
  list: PlacarEntry[];
  /** Dias de atendimento no mês da meta. */
  service: { days: number; total: number };
  /** A base andou para antes de um mês de evento: a nota avisa. */
  shifted?: boolean;
}

export function autoMetaFor(c: PlacarClient, l: ClientLadder | undefined, ctx: MetaContext): MetaChange | null {
  if (!c.meta_auto || !c.active || c.kind !== "resultado" || !c.result_kind) return null;
  const budget = Number(c.budget);
  if (!(budget > 0) || !l) return null;
  const roas = c.result_kind === "venda";
  const r = ladderRate(l, roas);
  if (!r) return null;
  const { target: tg, now, stretch } = r;
  const regua = Math.max(1, Math.round(budget * r.rate));
  const alvo = fmtRead(roas ? "roas" : "custo", tg.limit);
  const atual = now === null ? "" : fmtRead(roas ? "roas" : "custo", now);

  const sc = scoreFor(c, ctx.week, ctx.list);
  // Meta em taxa não tem piso em soma: o que foi entregue não se soma.
  const soma = !(roas && c.meta_mode === "taxa");
  const g = challengeGoal({ regua, sum: sc.sum, weeks: sc.weeks, soma, days: ctx.service.days, total: ctx.service.total });
  const floorWins = g.floor !== null && g.delivered !== null && g.floor > regua;

  // A janela de 4 semanas termina no domingo da semana base.
  const untilDay = weekLabel(ctx.week).split(" a ")[1];
  let note: string;
  let target: string;
  if (floorWins) {
    note = `Meta automática: entregue nas 4 semanas até ${untilDay} (${nf.format(g.delivered!)}) +20% (${nf.format(g.floor!)}), acima da régua (${nf.format(regua)})`;
    target = "entregue +20%";
  } else if (stretch) {
    note = `Meta automática: já faz ${atual} com a verba de R$ ${nf.format(budget)}, meta 10% acima do que faz hoje`;
    target = `hoje ${atual} +10%`;
  } else {
    note = roas
      ? `Meta automática: verba R$ ${nf.format(budget)} × retorno-alvo ${alvo} (${tg.tier})`
      : `Meta automática: verba R$ ${nf.format(budget)} ÷ custo-alvo ${alvo} (${tg.tier})`;
    target = `${tg.tier} ${alvo}`;
  }
  const extra: string[] = [];
  if (ctx.service.days < ctx.service.total) extra.push(`${ctx.service.days} de ${ctx.service.total} dias de atendimento`);
  if (ctx.shifted) extra.push(`base sem mês de evento: 4 semanas até ${untilDay}`);
  if (g.review) {
    extra.push(`a régua passou do dobro do entregue (${nf.format(g.delivered ?? 0)}): conferir a verba do placar contra o gasto real`);
  }
  if (extra.length) note += `; ${extra.join("; ")}`;
  return { client: c.id, name: c.name, from: c.meta_value, to: g.to, target, note, week: ctx.week, regua, floor: g.floor, review: g.review };
}

export interface MetasResult {
  week: string;
  /** Mês da meta (AAAA-MM). */
  month: string;
  /** Semana base do e-commerce: anterior aos meses de evento. */
  base: string;
  changed: MetaChange[];
  skipped: string[];
}

interface Inputs {
  clients: PlacarClient[];
  byClient: Map<string, PlacarEntry[]>;
  /** Escada na semana fechada (tudo, menos e-commerce). */
  ladder: Map<string, ClientLadder>;
  /** Escada na semana base (e-commerce). */
  baseLadder: Map<string, ClientLadder>;
  base: string;
}

async function load(store: PlacarStore, week: string): Promise<Inputs> {
  const base = baseWeek(week);
  const [clients, entries, benchmarks] = await Promise.all([
    store.listClients(),
    store.listEntries(addWeeks(week, -30)),
    store.listBenchmarks(),
  ]);
  const by = byClient(entries);
  const ladder = buildLadder(clients, by, benchmarks, week);
  const baseLadder = base === week ? ladder : buildLadder(clients, by, benchmarks, base);
  return { clients, byClient: by, ladder, baseLadder, base };
}

function metaOf(inp: Inputs, c: PlacarClient, week: string, month: string, pedidos: PlacarPedido[]) {
  const p = pedidos.find((x) => x.client === c.id && x.month === month);
  const roas = c.result_kind === "venda";
  const w = roas ? inp.base : week;
  return autoMetaFor(c, (roas ? inp.baseLadder : inp.ladder).get(c.id), {
    week: w,
    list: inp.byClient.get(c.id) ?? [],
    service: serviceDays(month, p?.service_from ?? null, p?.service_to ?? null),
    shifted: roas && inp.base !== week,
  });
}

/** Recalcula e grava a meta dos clientes com meta automática. `dry` só calcula. */
export async function refreshAutoMetas(
  store: PlacarStore,
  dry = false,
  month = currentMonth(),
  week = lastClosedWeek(),
): Promise<MetasResult> {
  const inp = await load(store, week);
  const pedidos = await store.listPedidos(month);
  const changed: MetaChange[] = [];
  const skipped: string[] = [];
  const stamp = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  for (const c of inp.clients) {
    if (!c.meta_auto) continue;
    const m = metaOf(inp, c, week, month, pedidos);
    if (!m) {
      skipped.push(c.id);
      continue;
    }
    changed.push(m);
    if (dry) continue;
    await writeMeta(store, c, m, stamp);
  }
  return { week, month, base: inp.base, changed, skipped };
}

async function writeMeta(store: PlacarStore, c: PlacarClient, m: MetaChange, stamp: string) {
  await store.updateClient(c.id, {
    meta_value: m.to,
    meta_period: "mes",
    meta_mode: c.result_kind === "venda" && c.meta_mode === "taxa" ? "taxa" : "soma",
    meta_note: `${m.note}, ${stamp}`,
    meta_review: m.review,
    updated_at: new Date().toISOString(),
  });
}

const stampNow = () => new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

/** Calcula a meta do cliente pela régua, sem gravar. */
async function computeMeta(store: PlacarStore, clientId: string, month: string): Promise<MetaChange | null> {
  const week = lastClosedWeek();
  const inp = await load(store, week);
  const c = inp.clients.find((x) => x.id === clientId);
  if (!c) return null;
  return metaOf(inp, c, week, month, await store.listPedidos(month));
}

/**
 * Recalcula agora a meta de um cliente pela régua, com a verba que está na ficha.
 * Grava a meta do mês `month` (o corrente, como o cron faria, com os dias de atendimento desse mês).
 */
export async function autoMetaNow(store: PlacarStore, clientId: string, month = currentMonth()): Promise<MetaChange | null> {
  const m = await computeMeta(store, clientId, month);
  if (!m) return null;
  const c = await store.getClient(clientId);
  if (!c) return null;
  await writeMeta(store, c, m, stampNow());
  return m;
}

/**
 * É o que roda quando o dono ajusta a verba a partir do pedido do cliente
 * (docs/placar-pedido-cliente.md): o pedido nunca vira meta, a verba é o botão.
 * `written` é a meta do mês corrente, gravada na ficha; `shown` é a meta do mês do pedido, só
 * calculada, para o texto da resposta ao cliente. Quando os meses coincidem, é a mesma conta.
 */
export async function adjustBudgetMeta(
  store: PlacarStore,
  clientId: string,
  requestMonth: string,
  current = currentMonth(),
): Promise<{ written: MetaChange; shown: MetaChange } | null> {
  const written = await autoMetaNow(store, clientId, current);
  if (!written) return null;
  if (requestMonth === current) return { written, shown: written };
  const shown = await computeMeta(store, clientId, requestMonth);
  return { written, shown: shown ?? written };
}
