import assert from "node:assert/strict";
import { test } from "node:test";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { adjustBudgetMeta, autoMetaFor } from "../../src/lib/placar/metas";
import { currentMonth, nextMonth } from "../../src/lib/placar/pedido-shared";
import { addWeeks, lastClosedWeek } from "../../src/lib/placar/score";
import { getStore, normalizePedido } from "../../src/lib/placar/store";
import { normalizeClient, normalizeEntry } from "../../src/lib/placar/store";
import { lad } from "./helpers";

const c = normalizeClient({
  id: "x",
  name: "X",
  kind: "resultado",
  result_kind: "conversa",
  meta_auto: true,
  active: true,
  budget: 1000,
  meta_mode: "soma",
  meta_period: "mes",
  meta_value: 50,
  sector: "saude",
});
const weekly = (client: string, value: number, weeks: string[]) =>
  weeks.map((week) => normalizeEntry({ id: `${client}_${week}`, client, week, weeks: 1, value }));
const list = weekly("x", 30, ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]);
const venda = { ...c, result_kind: "venda" as const, budget: 5000 };
const vendaList = weekly("x", 250, ["2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"]);

test("régua perde para o entregue +20%", () => {
  const m = autoMetaFor(c, lad(20, { tier: "prata", limit: 25 }), { week: "2026-11-23", list, service: { days: 30, total: 30 } })!;
  assert.deepEqual([m.regua, m.floor, m.to, m.review], [55, 144, 144, false]);
  assert.match(m.note, /entregue nas 4 semanas até 29\/11 \(120\) \+20% \(144\), acima da régua \(55\)/);
});
test("dias de atendimento reduzem na proporção", () => {
  const m = autoMetaFor(c, lad(20, { tier: "prata", limit: 25 }), { week: "2026-11-23", list, service: { days: 15, total: 30 } })!;
  assert.equal(m.to, 72);
  assert.match(m.note, /15 de 30 dias de atendimento/);
});
test("venda com verba inflada: régua acima do dobro do entregue pede revisão", () => {
  // venda, verba 5000, lançamentos somando 1000 em R$; ROAS atual 10,13 dá régua 55.715
  const m = autoMetaFor(venda, lad(10.13, { tier: "ouro", limit: 8 }), { week: "2026-10-26", list: vendaList, service: { days: 31, total: 31 } })!;
  assert.deepEqual([m.to, m.review, m.week], [55715, true, "2026-10-26"]);
  assert.match(m.note, /conferir a verba/);
});
test("sem meta_auto, sem verba ou sem ladder: null", () => {
  const ctx = { week: "2026-11-23", list, service: { days: 30, total: 30 } };
  const l = lad(20, { tier: "prata", limit: 25 });
  assert.equal(autoMetaFor({ ...c, meta_auto: false }, l, ctx), null);
  assert.equal(autoMetaFor({ ...c, budget: 0 }, l, ctx), null);
  assert.equal(autoMetaFor(c, undefined, ctx), null);
});

test("ajuste de verba: a meta gravada é a do mês corrente; o texto ao cliente usa o mês do pedido", async () => {
  const file = join(tmpdir(), `placar-metas-${process.pid}-${Date.now()}.json`);
  process.env.PLACAR_FILE = file;
  delete process.env.PLACAR_SUPABASE_URL;
  delete process.env.PLACAR_SUPABASE_SERVICE_KEY;
  try {
    const store = await getStore();
    assert.equal(store.where, file);
    const cur = currentMonth();
    const next = nextMonth();
    await store.insertClient({ ...c, id: "fake", meta_value: 50, budget: 1000 });
    await store.putBenchmark({
      id: "saude_conversa_meta", sector: "saude", result_kind: "conversa", platform: "meta", metric: "custo",
      p25: 6, p50: 8, p75: 12, p90: 15, source: "teste", captured_at: null, updated_at: new Date().toISOString(),
    });
    const week = lastClosedWeek();
    for (const w of [0, -1, -2, -3].map((n) => addWeeks(week, n))) {
      await store.putEntry(normalizeEntry({ id: `fake_${w}`, client: "fake", week: w, weeks: 1, value: 30, spend: 300 }));
    }
    // Pedido do mês seguinte atende só de 15 a 28: 14 dias.
    await store.putPedido(
      normalizePedido({ id: `fake_${next}`, client: "fake", month: next, wanted_value: 400, service_from: `${next}-15`, service_to: `${next}-28` }),
    );
    const r = await adjustBudgetMeta(store, "fake", next, cur);
    assert.ok(r, "cliente fake precisa estar na régua");
    const stored = (await store.getClient("fake"))!;
    assert.equal(stored.meta_value, r.written.to);
    assert.equal(r.written.to > r.shown.to, true, "o mês corrente, sem pedido parcial, não encolhe como o mês do pedido");
    assert.match(r.shown.note, /14 de \d+ dias de atendimento/);
    assert.doesNotMatch(r.written.note, /dias de atendimento/);
    assert.doesNotMatch(stored.meta_note, /dias de atendimento/);
    // Mesmo mês: uma conta só.
    const same = await adjustBudgetMeta(store, "fake", cur, cur);
    assert.equal(same!.written, same!.shown);
  } finally {
    await rm(file, { force: true });
  }
});
