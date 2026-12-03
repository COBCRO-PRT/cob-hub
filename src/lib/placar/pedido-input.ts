/**
 * Entrada do pedido do cliente: valida o corpo do PUT e monta as linhas a gravar.
 * Puro (sem I/O, sem next), para rodar no `npm run test:placar`.
 */
import { pedidoId } from "./pedido";
import { currentMonth, monthLabel } from "./pedido-shared";
import { parseDecLoose } from "./score";
import type { PlacarOutcome, PlacarPedido, WantedKind as WantedKindType } from "./types";

export type WantedKind = WantedKindType;

export interface OutcomeInput {
  month: string;
  leads_total: number | null;
  off_profile: number;
  no_reply: number;
  not_reached_sales: number;
  quote_sent: number;
  too_expensive: number;
  negotiating: number;
  closed: number;
}

export interface PedidoInput {
  wanted: number;
  wantedKind: WantedKind;
  score: number;
  note: string;
  serviceFrom: string | null;
  serviceTo: string | null;
  outcome: OutcomeInput | null;
}

export interface PedidoCtx {
  /** Mês do pedido, AAAA-MM. */
  month: string;
  now: Date;
  /** Unidade de venda da ficha ("matrículas"); vazio = o cliente não pede em unidade do negócio. */
  saleUnit: string;
  /** O cliente conta o que aconteceu com os contatos (result_kind lead ou conversa). */
  asksOutcome: boolean;
}

type Parsed = { ok: true; value: PedidoInput } | { ok: false; error: string };
const bad = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** Os dois meses antes do mês corrente em São Paulo, do mais novo para o mais velho. */
export function outcomeMonths(now: Date): [string, string] {
  const [y, m] = currentMonth(now).split("-").map(Number);
  const ago = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 - n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  };
  return [ago(1), ago(2)];
}

/**
 * O corpo do PUT traz o mês que a página mostrava. Se ele já virou (a página abriu num mês e foi
 * enviada no outro), nada é gravado. Sem o campo (página de antes do deploy), vale o mês do servidor.
 */
export function requestMonthError(raw: unknown, expected: string): { status: 400 | 409; error: string } | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return { status: 400, error: "Mês do pedido inválido. Recarregue a página." };
  if (raw !== expected) return { status: 409, error: "Esse mês já virou. Recarregue a página." };
  return null;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** AAAA-MM-DD que existe no calendário. */
function isRealDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Inteiro de 0 para cima; vazio conta como zero. */
function count(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return 0;
  const n = typeof v === "number" ? v : Number(String(v).trim());
  return Number.isInteger(n) && n >= 0 ? n : null;
}

function parseOutcome(o: Record<string, unknown>, now: Date): { ok: true; value: OutcomeInput } | { ok: false; error: string } {
  const month = text(o.month, 7);
  if (!outcomeMonths(now).includes(month)) return bad("Esse mês já fechou. Recarregue a página.");
  const total = o.leads_total === undefined || o.leads_total === null || o.leads_total === "" ? null : count(o.leads_total);
  const off_profile = count(o.off_profile);
  const no_reply = count(o.no_reply);
  const not_reached_sales = count(o.not_reached_sales);
  const quote_sent = count(o.quote_sent);
  const too_expensive = count(o.too_expensive);
  const negotiating = count(o.negotiating);
  const closed = count(o.closed);
  const nums = [off_profile, no_reply, not_reached_sales, quote_sent, too_expensive, negotiating, closed];
  const leads_total = total;
  if (nums.some((n) => n === null) || (o.leads_total !== undefined && o.leads_total !== null && o.leads_total !== "" && total === null))
    return bad("Use números inteiros, de 0 para cima.");
  const v = {
    month,
    leads_total,
    off_profile: off_profile!,
    no_reply: no_reply!,
    not_reached_sales: not_reached_sales!,
    quote_sent: quote_sent!,
    too_expensive: too_expensive!,
    negotiating: negotiating!,
    closed: closed!,
  };
  if (v.not_reached_sales > v.no_reply)
    return bad("Os que não chegaram ao comercial entram em sem resposta: não podem ser mais que eles.");
  // not_reached_sales é parte de no_reply: fica fora da soma.
  const sum = v.off_profile + v.no_reply + v.quote_sent + v.too_expensive + v.negotiating + v.closed;
  if (v.leads_total !== null && sum > v.leads_total) return bad(`A soma passou dos ${v.leads_total} contatos do mês.`);
  return { ok: true, value: v };
}

/** Valida o corpo do PUT. Corpo sem os campos novos vale como antes: mês inteiro, resultado, sem retorno. */
export function parsePedidoInput(b: Record<string, unknown>, ctx: PedidoCtx): Parsed {
  const wanted = parseDecLoose(b.wanted_value);
  if (wanted === null || Number.isNaN(wanted) || wanted < 0) return bad("Diga o resultado que você quer, em número.");
  const score = parseDecLoose(b.score);
  if (score === null || Number.isNaN(score) || score < 0 || score > 10) return bad("A nota vai de 0 a 10.");
  const note = text(b.note, 500);
  const wantedKind: WantedKind = b.wanted_kind === "business" && ctx.saleUnit ? "business" : "result";

  let serviceFrom: string | null = null;
  let serviceTo: string | null = null;
  if (b.full_month === false) {
    const from = text(b.service_from, 10);
    const to = text(b.service_to, 10);
    if (!from || !to) return bad(`Diga de que dia a que dia vocês atendem em ${monthLabel(ctx.month)}.`);
    if (!isRealDate(from) || !isRealDate(to) || !from.startsWith(ctx.month) || !to.startsWith(ctx.month))
      return bad(`As datas precisam estar dentro de ${monthLabel(ctx.month)}.`);
    if (from > to) return bad("A data de início vem antes da data de fim.");
    serviceFrom = from;
    serviceTo = to;
  }

  let outcome: OutcomeInput | null = null;
  const raw = b.outcome;
  if (ctx.asksOutcome && raw && typeof raw === "object" && !Array.isArray(raw)) {
    const r = parseOutcome(raw as Record<string, unknown>, ctx.now);
    if (!r.ok) return r;
    outcome = r.value;
  }
  return { ok: true, value: { wanted, wantedKind, score, note, serviceFrom, serviceTo, outcome } };
}

export interface PedidoBase {
  id: string;
  client: string;
  month: string;
  label: string;
  now: string;
}

/**
 * Monta o pedido a gravar. A resposta do dono (answer, answered_at, accepted) fica quando o número
 * e a unidade pedidos não mudaram; se mudaram, ela era para outro número e sai.
 */
export function mergePedido(prev: PlacarPedido | undefined, input: PedidoInput, base: PedidoBase): PlacarPedido {
  const same = !!prev && prev.wanted_value === input.wanted && prev.wanted_kind === input.wantedKind;
  return {
    id: base.id,
    client: base.client,
    month: base.month,
    wanted_value: input.wanted,
    wanted_label: base.label,
    score: input.score,
    note: input.note,
    created_at: base.now,
    answered_at: same ? prev.answered_at : null,
    answer: same ? prev.answer : "",
    accepted: same ? prev.accepted : false,
    service_from: input.serviceFrom,
    service_to: input.serviceTo,
    wanted_kind: input.wantedKind,
  };
}

/** Monta o retorno a gravar; reenviar o mesmo mês atualiza a linha e guarda o created_at. */
export function mergeOutcome(prev: PlacarOutcome | undefined, o: OutcomeInput, client: string, now: string): PlacarOutcome {
  return { id: pedidoId(client, o.month), client, ...o, created_at: prev?.created_at ?? now, updated_at: now };
}
