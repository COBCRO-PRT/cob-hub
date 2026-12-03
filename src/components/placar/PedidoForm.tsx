"use client";

import { useState } from "react";
import { Button, Notice, Pill, Surface } from "@/components/ui";
import { CONTROL } from "@/components/ui/field";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";
import { decText } from "@/lib/placar/score";
import type { PlacarOutcome, WantedKind } from "@/lib/placar/types";
import { send } from "./PlacarDialogs";

const nf = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const SCORES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** "R$ em vendas" vira prefixo "R$" e sufixo "em vendas"; "contatos" vira só sufixo. */
function splitUnit(unit: string): { prefix: string | null; suffix: string } {
  return unit.startsWith("R$ ") ? { prefix: "R$", suffix: unit.slice(3) } : { prefix: null, suffix: unit };
}

const OUTCOME_FIELDS = [
  { key: "off_profile", label: "Fora do perfil (fornecedor, vaga de emprego, engano, outra cidade)" },
  { key: "no_reply", label: "Sem resposta (não respondeu ou parou no meio)" },
  { key: "quote_sent", label: "Orçamento enviado" },
  { key: "too_expensive", label: "Acharam caro e não fizeram contraproposta" },
  { key: "negotiating", label: "Em negociação" },
  { key: "closed", label: "Fechado" },
] as const;

type CountKey = (typeof OUTCOME_FIELDS)[number]["key"] | "not_reached_sales";
type Counts = Record<CountKey, string>;

const countOf = (v: number | undefined) => (v ? String(v) : "");
const num = (v: string) => (v.trim() === "" ? 0 : Number(v));

/**
 * A página do cliente (docs/placar-pedido-cliente.md): perguntas numeradas, um minuto,
 * celular primeiro. Sem a meta da COB; só a referência neutra do último período.
 * Uma ideia visual: as perguntas numeradas. O acento fica no botão de mandar.
 */
export function PedidoForm({
  client,
  code,
  name,
  owner,
  month,
  unit,
  monthKey,
  saleUnit,
  reference,
  outcome,
  previous,
}: {
  client: string;
  code: string;
  name: string;
  owner: string;
  /** "dezembro de 2026". */
  month: string;
  unit: string;
  /** Mês do pedido, AAAA-MM: limita as datas de atendimento. */
  monthKey: string;
  /** Unidade de venda da ficha ("matrículas"); vazio = pede só o resultado da mídia. */
  saleUnit: string;
  /** Resultado das últimas semanas fechadas, na unidade da ficha. Nulo sem leitura. */
  reference: { value: number; weeks: number } | null;
  /** Retorno dos contatos do mês passado; nulo quando o link não traz o mês ou o cliente não é de lead/conversa. */
  outcome: { month: string; label: string; leads: number; previous: PlacarOutcome | null } | null;
  /** Pedido já enviado neste mês, para o cliente ver o que mandou. */
  previous: { wanted: number; score: number; note: string; serviceFrom: string | null; serviceTo: string | null; wantedKind: WantedKind } | null;
}) {
  const [wanted, setWanted] = useState(previous ? decText(previous.wanted) : "");
  const [score, setScore] = useState<number | null>(previous?.score ?? null);
  const [note, setNote] = useState(previous?.note ?? "");
  const [fullMonth, setFullMonth] = useState(!previous?.serviceFrom);
  const [from, setFrom] = useState(previous?.serviceFrom ?? "");
  const [to, setTo] = useState(previous?.serviceTo ?? "");
  const [counts, setCounts] = useState<Counts>(() => {
    const p = outcome?.previous;
    return {
      off_profile: countOf(p?.off_profile),
      no_reply: countOf(p?.no_reply),
      not_reached_sales: countOf(p?.not_reached_sales),
      quote_sent: countOf(p?.quote_sent),
      too_expensive: countOf(p?.too_expensive),
      negotiating: countOf(p?.negotiating),
      closed: countOf(p?.closed),
    };
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const monthName = month.split(" de ")[0];
  const { prefix, suffix } = splitUnit(unit);
  const wantedSuffix = saleUnit || suffix;
  const outcomeMonth = outcome ? outcome.label.split(" de ")[0] : "";
  // "Nem chegaram ao comercial" é parte de "sem resposta": fica fora da soma.
  const sum = OUTCOME_FIELDS.reduce((t, f) => t + num(counts[f.key]), 0);
  const offset = outcome ? 1 : 0;
  const lastDay = new Date(Date.UTC(Number(monthKey.slice(0, 4)), Number(monthKey.slice(5, 7)), 0)).getUTCDate();
  const who = owner || "A Colombo Media";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (score === null) {
      setError("Escolha uma nota de 0 a 10 para o mês que passou.");
      return;
    }
    setPending(true);
    setError(null);
    const err = await send("/api/placar/pedido", "PUT", {
      client,
      code,
      month: monthKey,
      wanted_value: wanted,
      wanted_kind: saleUnit ? "business" : "result",
      score,
      note,
      full_month: fullMonth,
      ...(fullMonth ? {} : { service_from: from, service_to: to }),
      ...(outcome
        ? {
            outcome: {
              month: outcome.month,
              leads_total: outcome.leads,
              ...Object.fromEntries((Object.keys(counts) as CountKey[]).map((k) => [k, num(counts[k])])),
            },
          }
        : {}),
    });
    setPending(false);
    if (err) setError(err);
    else setSent(true);
  }

  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-bg px-4 py-8 sm:px-6">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-glow-accent opacity-60" />
      <Surface light className="relative w-full max-w-[460px] p-6 sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <Logo className="h-5" />
          <Pill tone="neutral">{month}</Pill>
        </div>

        {sent ? (
          <div className="mt-8">
            <p className="type-caption text-mute">{name}</p>
            <h1 className="type-display mt-2 text-fg">Recebido.</h1>
            <p className="type-body mt-3 text-mute">
              {who} responde até o dia 1. Se mudar de ideia, abra este link de novo e mande outro número.
            </p>
          </div>
        ) : (
          <>
            <p className="type-caption mt-8 text-mute">{name}</p>
            <h1 className="type-display mt-2 text-balance text-fg">O que você quer de resultado em {monthName}?</h1>

            <div className="mt-5 flex items-baseline justify-between gap-3 rounded-sm border border-line bg-surface-2 px-4 py-3">
              <span className="type-caption text-mute">{reference ? `Últimas ${reference.weeks} semanas` : "Leitura"}</span>
              {reference ? (
                <span className="type-metric-sm text-fg">
                  {prefix ? `${prefix} ` : ""}
                  {nf.format(reference.value)} <span className="type-caption font-medium text-mute">{suffix}</span>
                </span>
              ) : (
                <span className="type-caption text-mute">ainda sem período fechado</span>
              )}
            </div>

            <form onSubmit={submit} className="mt-8 flex flex-col gap-8">
              {outcome && (
                <Question n={1} id="off_profile" text={`Em ${outcomeMonth} chegaram ${outcome.leads} contatos pelos anúncios. Quantos foram...`}>
                  <div className="flex flex-col gap-3">
                    {OUTCOME_FIELDS.map((f) => (
                      <div key={f.key} className="flex flex-col gap-2">
                        <CounterRow id={f.key} label={f.label} value={counts[f.key]} onChange={(v) => setCounts((c) => ({ ...c, [f.key]: v }))} />
                        {f.key === "no_reply" && (
                          <CounterRow
                            id="not_reached_sales"
                            label="Desses, quantos nem chegaram ao comercial?"
                            value={counts.not_reached_sales}
                            onChange={(v) => setCounts((c) => ({ ...c, not_reached_sales: v }))}
                            indent
                          />
                        )}
                      </div>
                    ))}
                  </div>
                  <p aria-live="polite" className={cn("type-caption tabular-nums", sum > outcome.leads ? "text-bad" : "text-mute")}>
                    {sum} de {outcome.leads}
                  </p>
                </Question>
              )}

              <Question n={1 + offset} id="wanted" text={saleUnit ? `Quantas ${saleUnit} vocês querem em ${monthName}?` : `Que resultado você quer em ${monthName}?`}>
                <div className="relative">
                  {!saleUnit && prefix && <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center type-subtitle text-mute">{prefix}</span>}
                  <input
                    id="wanted"
                    type="text"
                    inputMode="decimal"
                    required
                    value={wanted}
                    onChange={(e) => setWanted(e.target.value)}
                    placeholder="0"
                    className={cn(CONTROL, "py-3 type-subtitle sm:text-base", !saleUnit && prefix ? "pl-11" : "", "pr-28")}
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center type-caption text-mute">{wantedSuffix}</span>
                </div>
              </Question>

              <Question n={2 + offset} id="full-yes" text="Vocês atendem o mês inteiro?">
                <div role="radiogroup" aria-label="Atendimento do mês" className="flex gap-2">
                  {[
                    { id: "full-yes", on: fullMonth, text: "Sim", set: true },
                    { id: "full-no", on: !fullMonth, text: "Não", set: false },
                  ].map((o) => (
                    <button
                      key={o.id}
                      id={o.id}
                      type="button"
                      role="radio"
                      aria-checked={o.on}
                      onClick={() => setFullMonth(o.set)}
                      className={cn(
                        "h-11 flex-1 rounded-sm border type-caption outline-none motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                        o.on ? "border-accent bg-accent-soft font-semibold text-accent-text" : "border-line bg-surface-2 text-fg hover:border-line-strong",
                      )}
                    >
                      {o.text}
                    </button>
                  ))}
                </div>
                {!fullMonth && (
                  <div className="flex items-center gap-2">
                    <span className="type-caption text-mute">De</span>
                    <input
                      type="date"
                      aria-label="Primeiro dia de atendimento"
                      required
                      value={from}
                      min={`${monthKey}-01`}
                      max={`${monthKey}-${String(lastDay).padStart(2, "0")}`}
                      onChange={(e) => setFrom(e.target.value)}
                      className={CONTROL}
                    />
                    <span className="type-caption text-mute">a</span>
                    <input
                      type="date"
                      aria-label="Último dia de atendimento"
                      required
                      value={to}
                      min={`${monthKey}-01`}
                      max={`${monthKey}-${String(lastDay).padStart(2, "0")}`}
                      onChange={(e) => setTo(e.target.value)}
                      className={CONTROL}
                    />
                  </div>
                )}
              </Question>

              <Question n={3 + offset} id="score-0" text="De 0 a 10, como foi o mês que passou com a Colombo Media?">
                <div role="radiogroup" aria-label="Nota de 0 a 10" className="grid grid-cols-6 gap-1.5 sm:grid-cols-11 sm:gap-1">
                  {SCORES.map((n) => {
                    const on = score === n;
                    return (
                      <button
                        key={n}
                        id={`score-${n}`}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setScore(n)}
                        className={cn(
                          "h-11 rounded-sm border type-caption tabular-nums outline-none motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                          on ? "border-accent bg-accent-soft font-semibold text-accent-text" : "border-line bg-surface-2 text-fg hover:border-line-strong",
                        )}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
                <div className="flex justify-between type-caption text-dim">
                  <span>ruim</span>
                  <span>ótimo</span>
                </div>
              </Question>

              <Question n={4 + offset} id="note" text="O que muda no seu negócio no mês que vem?" hint="Promoção, estoque, férias, lançamento. Pode deixar em branco.">
                <textarea
                  id="note"
                  rows={3}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className={cn(CONTROL, "min-h-20 resize-y")}
                />
              </Question>

              {error && <Notice tone="bad">{error}</Notice>}

              <div className="flex flex-col gap-3">
                <Button type="submit" variant="primary" size="lg" pending={pending} className="w-full">
                  Mandar para a Colombo Media
                </Button>
                <p className="text-center type-caption text-dim">Leva um minuto. {who} responde até o dia 1.</p>
              </div>
            </form>
          </>
        )}
      </Surface>
    </main>
  );
}

/** Uma linha do retorno: rótulo e contador inteiro de 0 para cima. */
function CounterRow({ id, label, value, onChange, indent }: { id: string; label: string; value: string; onChange: (v: string) => void; indent?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between gap-3", indent && "pl-4")}>
      <label htmlFor={id} className="type-caption flex-1 text-fg">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min="0"
        step="1"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="0"
        className={cn(CONTROL, "w-20 shrink-0 text-right tabular-nums")}
      />
    </div>
  );
}

/** Uma pergunta numerada: índice apagado, pergunta em frase, o controle embaixo. */
function Question({ n, id, text, hint, children }: { n: number; id: string; text: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <label htmlFor={id} className="flex items-start gap-3">
        <span className="type-caption shrink-0 pt-0.5 tabular-nums text-dim">{n}</span>
        <span className="type-subtitle text-fg">{text}</span>
      </label>
      <div className="flex flex-col gap-2 sm:pl-6">
        {children}
        {hint && <p className="type-caption text-dim">{hint}</p>}
      </div>
    </div>
  );
}
