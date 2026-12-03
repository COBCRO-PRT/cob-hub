import { redirect } from "next/navigation";
import { PedidoInvalid } from "@/components/placar/PedidoInvalid";
import { pedidoCode } from "@/lib/placar/pedido";
import { isSentinelId, outcomeParams, shortLinkTarget } from "@/lib/placar/pedido-link";
import { getStore } from "@/lib/placar/store";

export const metadata = {
  title: "Seu resultado do mês · Colombo Media",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/** Link curto do relatório (Sentinel): `/meta/s/<uuid>?mes=AAAA-MM&leads=N` leva à página da meta. */
export default async function LinkCurto({
  params,
  searchParams,
}: {
  params: Promise<{ sid: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { sid } = await params;
  if (!isSentinelId(sid)) return <PedidoInvalid />;

  const store = await getStore();
  const c = await store.getClientBySentinelId(sid.toLowerCase());
  if (!c || !c.active) return <PedidoInvalid />;
  const code = await pedidoCode(c.id);
  if (!code) return <PedidoInvalid />;

  redirect(shortLinkTarget(c.id, code, outcomeParams(await searchParams, new Date())));
}
