import assert from "node:assert/strict";
import { test } from "node:test";
import { mergePedido, outcomeMonths, parsePedidoInput, requestMonthError } from "../../src/lib/placar/pedido-input";
import { normalizePedido } from "../../src/lib/placar/store";

const ctx = { month: "2027-01", now: new Date("2026-12-10T12:00:00-03:00"), saleUnit: "", asksOutcome: true };
const body = { wanted_value: "15", score: 8, note: "", full_month: true };
function ok<T>(r: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!r.ok) throw new Error(r.error);
  return r.value;
}
const pedido = normalizePedido({ id: "x_2027-01", client: "x", month: "2027-01" });
const base = { id: "x_2027-01", client: "x", month: "2027-01", label: "contatos", now: "2026-12-10T15:00:00Z" };

test("os dois meses antes do corrente, em São Paulo", () => {
  assert.deepEqual(outcomeMonths(new Date("2026-12-10T12:00:00-03:00")), ["2026-11", "2026-10"]);
  assert.deepEqual(outcomeMonths(new Date("2027-01-15T12:00:00-03:00")), ["2026-12", "2026-11"]);
  assert.deepEqual(outcomeMonths(new Date("2027-02-01T01:00:00Z")), ["2026-12", "2026-11"]); // ainda 31/01 em SP
});

test("número com ponto ou vírgula", () => {
  for (const [v, n] of [["1.5", 1.5], ["1.500", 1500], ["1,5", 1.5]] as const)
    assert.equal(ok(parsePedidoInput({ ...body, wanted_value: v }, ctx)).wanted, n);
  for (const v of ["-3", "abc", ""]) assert.equal(parsePedidoInput({ ...body, wanted_value: v }, ctx).ok, false);
});

test("mês inteiro não grava datas; meio mês grava", () => {
  assert.equal(ok(parsePedidoInput(body, ctx)).serviceFrom, null);
  const v = ok(parsePedidoInput({ ...body, full_month: false, service_from: "2027-01-05", service_to: "2027-01-20" }, ctx));
  assert.deepEqual([v.serviceFrom, v.serviceTo], ["2027-01-05", "2027-01-20"]);
  // um dia só é intervalo válido (evento de um dia)
  const one = ok(parsePedidoInput({ ...body, full_month: false, service_from: "2027-01-05", service_to: "2027-01-05" }, ctx));
  assert.deepEqual([one.serviceFrom, one.serviceTo], ["2027-01-05", "2027-01-05"]);
  // corpo antigo, sem full_month, vale o mês inteiro
  const old = ok(parsePedidoInput({ wanted_value: "15", score: 8 }, ctx));
  assert.deepEqual([old.serviceFrom, old.serviceTo, old.wantedKind, old.outcome], [null, null, "result", null]);
});

test("datas fora do mês, invertidas ou pela metade", () => {
  for (const d of [
    { service_from: "2026-12-28", service_to: "2027-01-10" },
    { service_from: "2027-01-20", service_to: "2027-01-05" },
    { service_from: "2027-01-05" },
    { service_from: "2027-01-05", service_to: "2027-01-32" },
    { service_from: "2027-01-05", service_to: "lixo" },
  ])
    assert.equal(parsePedidoInput({ ...body, full_month: false, ...d }, ctx).ok, false);
});

test("unidade do negócio só com sale_unit", () => {
  assert.equal(ok(parsePedidoInput({ ...body, wanted_kind: "business" }, ctx)).wantedKind, "result");
  assert.equal(ok(parsePedidoInput({ ...body, wanted_kind: "business" }, { ...ctx, saleUnit: "matrículas" })).wantedKind, "business");
});

test("retorno: limites (caso Fundaparque, 7 de 8)", () => {
  const o = { month: "2026-11", leads_total: 8, off_profile: 2, no_reply: 4, not_reached_sales: 1, quote_sent: 0, too_expensive: 1, negotiating: 0, closed: 0 };
  assert.equal(ok(parsePedidoInput({ ...body, outcome: o }, ctx)).outcome?.no_reply, 4);
  assert.equal(parsePedidoInput({ ...body, outcome: { ...o, closed: 2 } }, ctx).ok, false); // 9 > 8
  assert.equal(parsePedidoInput({ ...body, outcome: { ...o, not_reached_sales: 5 } }, ctx).ok, false); // 5 > 4
  assert.equal(parsePedidoInput({ ...body, outcome: { ...o, month: "2026-09" } }, ctx).ok, false);
  assert.equal(parsePedidoInput({ ...body, outcome: { ...o, no_reply: 1.5 } }, ctx).ok, false);
  assert.equal(parsePedidoInput({ ...body, outcome: { ...o, off_profile: -1 } }, ctx).ok, false);
  assert.equal(ok(parsePedidoInput({ ...body, outcome: o }, { ...ctx, asksOutcome: false })).outcome, null);
});

test("retorno sem total de contatos pula só a soma", () => {
  const o = { month: "2026-11", leads_total: null, off_profile: 20, no_reply: 4, not_reached_sales: 5, quote_sent: 0, too_expensive: 0, negotiating: 0, closed: 0 };
  assert.equal(parsePedidoInput({ ...body, outcome: o }, ctx).ok, false); // 5 > 4 ainda vale
  assert.equal(ok(parsePedidoInput({ ...body, outcome: { ...o, not_reached_sales: 1 } }, ctx)).outcome?.leads_total, null);
});

test("mergePedido mantém a resposta do dono quando o número não mudou", () => {
  const prev = { ...pedido, wanted_value: 15, answer: "Mantivemos a régua", answered_at: "2026-12-02T10:00:00Z", accepted: false };
  const same = mergePedido(prev, ok(parsePedidoInput(body, ctx)), base);
  assert.deepEqual([same.answer, same.answered_at], ["Mantivemos a régua", "2026-12-02T10:00:00Z"]);
  const changed = mergePedido(prev, ok(parsePedidoInput({ ...body, wanted_value: "20" }, ctx)), base);
  assert.deepEqual([changed.answer, changed.answered_at, changed.accepted], ["", null, false]);
});

test("requestMonthError: mês velho dá 409, sem o campo segue como antes, formato ruim dá 400", () => {
  assert.equal(requestMonthError(undefined, "2027-01"), null);
  assert.equal(requestMonthError(null, "2027-01"), null);
  assert.equal(requestMonthError("2027-01", "2027-01"), null);
  assert.deepEqual(requestMonthError("2026-12", "2027-01"), { status: 409, error: "Esse mês já virou. Recarregue a página." });
  for (const bad of ["2027-1", "2027-13", "janeiro", 202701, {}, ""]) assert.equal(requestMonthError(bad, "2027-01")?.status, 400);
});
