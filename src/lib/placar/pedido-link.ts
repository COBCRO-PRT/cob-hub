/**
 * Link curto do Sentinel (`/meta/s/<uuid>?mes=AAAA-MM&leads=N`): leitura dos parâmetros e
 * destino do redirect. Puro (sem I/O, sem next), para rodar no `npm run test:placar`.
 */
import { outcomeMonths } from "./pedido-input";
import { pedidoPath } from "./pedido";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isSentinelId = (s: string): boolean => UUID.test(s);

type SearchParams = Record<string, string | string[] | undefined>;

/** `mes` na janela de retorno e `leads` inteiro de 0 a 100000; qualquer outra coisa some. */
export function outcomeParams(sp: SearchParams, now: Date): { month: string; leads: number } | null {
  const mes = sp.mes;
  const leads = sp.leads;
  if (typeof mes !== "string" || typeof leads !== "string") return null;
  if (!outcomeMonths(now).includes(mes)) return null;
  if (!/^\d{1,6}$/.test(leads)) return null;
  const n = Number(leads);
  return n <= 100000 ? { month: mes, leads: n } : null;
}

export function shortLinkTarget(clientId: string, code: string, o: { month: string; leads: number } | null): string {
  const path = pedidoPath(clientId, code);
  return o ? `${path}?mes=${o.month}&leads=${o.leads}` : path;
}
