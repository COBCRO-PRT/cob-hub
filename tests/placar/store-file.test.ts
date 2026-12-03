import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { decText, parseDecLoose } from "../../src/lib/placar/score";
import { clientWriteRow, getStore, normalizeClient, normalizeOutcome, normalizePedido } from "../../src/lib/placar/store";

const cliente = (id: string) =>
  normalizeClient({ id, name: id, active: true, kind: "resultado", result_kind: "lead" });
const outcome = (client: string, month: string) =>
  normalizeOutcome({ id: `${client}_${month}`, client, month, leads_total: 8, off_profile: 2, no_reply: 4 });

test("linha antiga ganha os padrões", () => {
  const p = normalizePedido({ id: "a_2026-12", client: "a", month: "2026-12" });
  assert.deepEqual([p.service_from, p.service_to, p.wanted_kind], [null, null, "result"]);
  const c = normalizeClient({ id: "a" });
  assert.deepEqual([c.client_id, c.sale_unit], [null, ""]);
});

test("normalizeOutcome limpa contagens inválidas", () => {
  const o = normalizeOutcome({ id: "a_2026-11", client: "a", month: "2026-11-05", leads_total: "x", off_profile: -3, no_reply: "2.7", closed: 5 });
  assert.equal(o.month, "2026-11");
  assert.equal(o.leads_total, null);
  assert.deepEqual([o.off_profile, o.no_reply, o.not_reached_sales, o.closed], [0, 0, 0, 5]);
  assert.equal(normalizeOutcome({ leads_total: 0 }).leads_total, 0);
  assert.equal(normalizeOutcome({ leads_total: -1 }).leads_total, null);
});

test("file store grava e lê retorno e acha cliente pelo uuid do Sentinel", async () => {
  const file = join(tmpdir(), `placar-jornada-${process.pid}-${Date.now()}.json`);
  process.env.PLACAR_FILE = file;
  delete process.env.PLACAR_SUPABASE_URL;
  delete process.env.PLACAR_SUPABASE_SERVICE_KEY;
  try {
    const store = await getStore();
    assert.equal(store.where, file);
    await store.insertClient({ ...cliente("klein"), client_id: "0c2e3f13-451d-4d77-824b-0a3e8bded335" });
    await store.putOutcome(outcome("klein", "2026-11"));
    assert.equal((await store.listOutcomes("2026-11")).length, 1);
    assert.equal((await store.listOutcomes("2026-12")).length, 0);
    assert.equal((await store.getClientBySentinelId("0c2e3f13-451d-4d77-824b-0a3e8bded335"))?.id, "klein");
    assert.equal(await store.getClientBySentinelId("00000000-0000-4000-8000-000000000000"), null);
  } finally {
    await rm(file, { force: true });
  }
});

test("gravação no Supabase não leva client_id nem sale_unit vazio", () => {
  const c = { ...cliente("klein"), client_id: "0c2e3f13-451d-4d77-824b-0a3e8bded335" };
  const row = clientWriteRow(c) as Record<string, unknown>;
  assert.equal("client_id" in row, false);
  assert.equal("sale_unit" in row, false);
  assert.equal(row.id, "klein");
  assert.equal((clientWriteRow({ ...c, sale_unit: "pedido" }) as Record<string, unknown>).sale_unit, "pedido");
  assert.deepEqual(clientWriteRow({ meta_value: 5 }), { meta_value: 5 });
  // Patch: "" é limpar de propósito, a chave fica; client_id continua de fora.
  const patch = clientWriteRow({ sale_unit: "", client_id: "x" }, { patch: true }) as Record<string, unknown>;
  assert.deepEqual(patch, { sale_unit: "" });
});

test("decText: a vírgula do prefill volta igual por parseDecLoose", () => {
  for (const n of [1.234, 2.5, 1500, 0.5, 1234567]) assert.equal(parseDecLoose(decText(n)), n);
  assert.equal(decText(1.234), "1,234");
  assert.equal(parseDecLoose(String(1.234)), 1234); // o bug: o ponto decimal lido como milhar
  assert.equal(decText(null), "");
});
