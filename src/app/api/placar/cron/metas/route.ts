// Meta automática pela escada, todo dia 1 (vercel.json). Confere o CRON_SECRET; ?dry=1 só calcula
// e, só com dry, ?mes=AAAA-MM simula outro mês.
import { getStore } from "@/lib/placar/store";
import { refreshAutoMetas } from "@/lib/placar/metas";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ ok: false, error: "Não autorizado." }, { status: 401 });
  }
  try {
    const params = new URL(request.url).searchParams;
    const dry = params.get("dry") === "1";
    const mes = params.get("mes");
    if (mes !== null && !dry) return Response.json({ ok: false, error: "mes só vale junto com dry=1." }, { status: 400 });
    if (mes !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
      return Response.json({ ok: false, error: "mes precisa ser AAAA-MM." }, { status: 400 });
    }
    return Response.json({ ok: true, dry, ...(await refreshAutoMetas(await getStore(), dry, mes ?? undefined)) });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
