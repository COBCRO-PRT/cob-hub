/**
 * Régua pura da meta automática (sem store, sem relógio).
 *
 * `ladderRate` é a conta da escada (docs/placar-benchmark.md, "A escada") e
 * `challengeGoal` a regra das metas desafiadoras: a meta do mês é o maior entre
 * a régua e 120% do que o cliente entregou nas últimas 4 semanas.
 */
import { TIER_LABEL, type ClientLadder } from "./degrau";
import { addWeeks, DAY, parseIso, weeksBack } from "./score";

/** Quem já faz melhor que o degrau mirado recebe meta 10% acima do que faz hoje (11/11/2026). */
export const STRETCH = 1.1;
/** A meta sobe no máximo 50% sobre o que o cliente faz hoje com a verba (11/11/2026). */
export const CAP = 1.5;
/** A meta desafiadora é 20% acima do que o cliente entregou nas últimas 4 semanas (Matheus, 02 e 03/12/2026). */
export const CHALLENGE = 1.2;
/** Régua acima de 2x o entregue só acende "meta a revisar"; não muda o número. */
export const REVIEW_RATIO = 2;
/** Meses de evento (Dia das Mães e Black Friday): a base da venda não os usa. */
export const EVENT_MONTHS: ReadonlySet<number> = new Set([5, 11]);

/** O custo-alvo e o degrau mirado: o próximo acima, ou o próprio Ouro para quem já está lá. */
export function targetOf(l: ClientLadder): { tier: string; limit: number } | null {
  if (l.next) return { tier: TIER_LABEL[l.next.tier], limit: l.next.limit };
  const top = l.steps[0];
  return top ? { tier: TIER_LABEL[top.tier], limit: top.limit } : null;
}

export interface LadderRate {
  /** Resultado por real de verba: a meta da régua é `budget × rate`. */
  rate: number;
  /** O atual × 1,1 venceu o alvo da escada. */
  stretch: boolean;
  target: { tier: string; limit: number };
  now: number | null;
}

/**
 * Resultado por real de verba pela escada. O alvo é `limit` (ROAS) ou `1/limit` (custo).
 * Piso: o que o cliente já faz mais 10%; sem isso, quem está no topo ganhava meta pelo
 * custo do Ouro, pior que o custo real dele. Teto: atual × 1,5, um degrau de cada vez
 * (sem ele, R$ 161 por lead virava meta 14x maior). Sem leitura, só o alvo.
 */
export function ladderRate(l: ClientLadder, roas: boolean): LadderRate | null {
  const target = targetOf(l);
  if (!target) return null;
  const byTier = roas ? target.limit : 1 / target.limit;
  const now = l.read?.value ?? null;
  const atNow = now === null ? null : roas ? now : 1 / now;
  const byNow = atNow === null ? 0 : atNow * STRETCH;
  const stretch = byNow > byTier;
  const cap = atNow === null ? Infinity : atNow * CAP;
  return { rate: Math.min(stretch ? byNow : byTier, cap), stretch, target, now };
}

/** Verba que fecha a meta desejada com a taxa dada, sempre para cima, de 10 em 10. */
export function budgetForGoal(wanted: number, rate: number): number {
  if (!(wanted > 0)) return 0;
  // O 1e-9 evita que ruído de ponto flutuante (1600,0000000002) suba um degrau de 10.
  return Math.ceil(wanted / rate / 10 - 1e-9) * 10;
}

/** A semana (segunda, ISO) pertence ao mês da sua quinta-feira. */
export function isEventWeek(week: string): boolean {
  const thursday = new Date(parseIso(week).getTime() + 3 * DAY);
  return EVENT_MONTHS.has(thursday.getUTCMonth() + 1);
}

/**
 * Última semana cujas 4 semanas de janela não tocam evento. Volta uma semana por vez,
 * no máximo 26 vezes, e então devolve onde parou.
 */
export function baseWeek(W: string): string {
  let w = W;
  for (let i = 0; i < 26 && weeksBack(w, 4).some(isEventWeek); i++) w = addWeeks(w, -1);
  return w;
}

/**
 * Dias de atendimento no mês ("YYYY-MM"). `from`/`to` (ISO) já vêm validados; sem
 * data, vale o mês inteiro. Datas fora do mês são recortadas ao mês.
 */
export function serviceDays(month: string, from: string | null, to: string | null): { days: number; total: number } {
  const first = parseIso(month + "-01");
  const total = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const dayOf = (d: string) => Math.round((parseIso(d).getTime() - first.getTime()) / DAY) + 1;
  const start = Math.max(1, from === null ? 1 : dayOf(from));
  const end = Math.min(total, to === null ? total : dayOf(to));
  return { days: Math.max(0, end - start + 1), total };
}

export interface ChallengeInput {
  regua: number;
  /** Soma entregue nas semanas com leitura da janela. */
  sum: number;
  /** Semanas com leitura na janela de 4. */
  weeks: number;
  /** Só meta em soma tem piso desafiador; taxa não. */
  soma: boolean;
  days: number;
  total: number;
}

export interface ChallengeGoal {
  to: number;
  floor: number | null;
  delivered: number | null;
  review: boolean;
}

/** Meta do mês: o maior entre a régua e 120% do entregue (4 semanas), proporcional aos dias de atendimento. */
export function challengeGoal(i: ChallengeInput): ChallengeGoal {
  const delivered = i.soma && i.weeks > 0 ? (i.sum * 4) / i.weeks : null;
  const floor = delivered === null ? null : Math.round(delivered * CHALLENGE);
  const to = Math.max(1, Math.round((Math.max(i.regua, floor ?? 0) * i.days) / i.total));
  const review = delivered !== null && i.regua > REVIEW_RATIO * delivered;
  return { to, floor, delivered, review };
}
