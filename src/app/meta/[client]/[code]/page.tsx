import { PedidoForm } from "@/components/placar/PedidoForm";
import { PedidoInvalid } from "@/components/placar/PedidoInvalid";
import { currentMonth, monthLabel, nextMonth, pedidoCode, pedidoId, pedidoOf, referenceFor, unitOf } from "@/lib/placar/pedido";
import { outcomeParams } from "@/lib/placar/pedido-link";
import { addWeeks, lastClosedWeek } from "@/lib/placar/score";
import { getStore } from "@/lib/placar/store";

export const metadata = {
  title: "Seu resultado do mês · Colombo Media",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/** Página sem login: o código do link é a chave (docs/placar-pedido-cliente.md). */
export default async function MetaDoCliente({
  params,
  searchParams,
}: {
  params: Promise<{ client: string; code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { client, code } = await params;
  const sp = await searchParams;
  const expected = await pedidoCode(client);
  if (!expected || expected !== code) return <PedidoInvalid />;

  const store = await getStore();
  const c = await store.getClient(client);
  if (!c || !c.active) return <PedidoInvalid />;

  const month = nextMonth();
  const [entries, pedidos] = await Promise.all([store.listEntries(addWeeks(lastClosedWeek(), -8)), store.listPedidos(currentMonth())]);
  const ref = referenceFor(c, entries);
  const unit = unitOf(c);
  const prev = pedidoOf(pedidos, c.id, month);

  // O link curto manda mes e leads; a página refaz a conta e nunca confia no redirect.
  const asked = c.result_kind === "lead" || c.result_kind === "conversa" ? outcomeParams(sp, new Date()) : null;
  const previousOutcome = asked ? ((await store.listOutcomes(asked.month)).find((o) => o.id === pedidoId(c.id, asked.month)) ?? null) : null;

  return (
    <PedidoForm
      client={c.id}
      code={code}
      name={c.name}
      owner={c.owner}
      month={monthLabel(month)}
      monthKey={month}
      saleUnit={c.sale_unit}
      outcome={asked ? { month: asked.month, label: monthLabel(asked.month), leads: asked.leads, previous: previousOutcome } : null}
      unit={unit}
      reference={ref && ref.value > 0 ? { value: ref.value, weeks: ref.weeks } : null}
      previous={
        prev && prev.wanted_value !== null && prev.score !== null
          ? { wanted: prev.wanted_value, score: prev.score, note: prev.note, serviceFrom: prev.service_from, serviceTo: prev.service_to, wantedKind: prev.wanted_kind }
          : null
      }
    />
  );
}
