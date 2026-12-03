/**
 * Dry-run do cálculo do dia 1 sobre dumps JSON (nunca grava, nunca fala com o banco).
 *
 * Lê clients.json, entries.json, benchmarks.json e pedidos.json de uma pasta (cada um
 * como lista ou como { rows: [...] }), monta um store em memória e imprime o que
 * `refreshAutoMetas` calcularia. Os dumps têm dado de cliente: ficam fora do repo.
 *
 * Uso (Deno):
 *   deno run --unstable-sloppy-imports --no-config --allow-read --allow-env scripts/metas-dry-run.ts <pasta> [AAAA-MM] [segunda-fechada]
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { refreshAutoMetas } from "../src/lib/placar/metas";
import { normalizeBenchmark, normalizeClient, normalizeEntry, normalizePedido, type PlacarStore } from "../src/lib/placar/store";

const [dir, month, week] = process.argv.slice(2);
if (!dir) {
  console.error("Uso: metas-dry-run.ts <pasta-dos-dumps> [AAAA-MM] [segunda-da-semana-fechada]");
  process.exit(1);
}

function rows(name: string): Record<string, unknown>[] {
  const data = JSON.parse(readFileSync(join(dir, `${name}.json`), "utf8"));
  return Array.isArray(data) ? data : data.rows;
}

const clients = rows("clients").map(normalizeClient);
const entries = rows("entries").map(normalizeEntry);
const benchmarks = rows("benchmarks").map(normalizeBenchmark);
const pedidos = rows("pedidos").map(normalizePedido);

const no = (name: string) => () => {
  throw new Error(`${name}: o dry-run não usa este método`);
};
const store: PlacarStore = {
  kind: "file",
  where: "dumps em memória",
  listClients: async () => clients,
  getClient: async (id) => clients.find((c) => c.id === id) ?? null,
  getClientBySentinelId: no("getClientBySentinelId"),
  insertClient: no("insertClient"),
  updateClient: no("updateClient"),
  seedClient: no("seedClient"),
  listEntries: async (from) => entries.filter((e) => e.week >= from),
  putEntry: no("putEntry"),
  deleteEntry: no("deleteEntry"),
  listRodada: no("listRodada"),
  insertRodada: no("insertRodada"),
  listTasks: no("listTasks"),
  putTask: no("putTask"),
  listBenchmarks: async () => benchmarks,
  putBenchmark: no("putBenchmark"),
  listPedidos: async (from) => pedidos.filter((p) => p.month >= from),
  putPedido: no("putPedido"),
  listOutcomes: no("listOutcomes"),
  putOutcome: no("putOutcome"),
};

const nf = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const r = await refreshAutoMetas(store, true, month, week);
console.log(`Mês ${r.month}, semana fechada ${r.week}, base do e-commerce ${r.base}`);
console.log(`\n${r.changed.length} metas calculadas, ${r.skipped.length} sem régua (${r.skipped.join(", ") || "nenhum"})\n`);
console.log(["cliente", "de", "para", "semana", "revisão", "régua", "piso", "nota"].join("\t"));
for (const m of r.changed) {
  console.log(
    [m.client, m.from === null ? "-" : nf.format(m.from), nf.format(m.to), m.week, m.review ? "REVISAR" : "", nf.format(m.regua), m.floor === null ? "-" : nf.format(m.floor), m.note].join("\t"),
  );
}

console.log("\nResultado ativo com meta_auto desligado (o cron não mexe):\n");
console.log(["cliente", "meta atual", "período", "modo"].join("\t"));
for (const c of clients) {
  if (c.active && c.kind === "resultado" && !c.meta_auto) {
    console.log([c.id, c.meta_value === null ? "-" : nf.format(c.meta_value), c.meta_period, c.meta_mode].join("\t"));
  }
}
