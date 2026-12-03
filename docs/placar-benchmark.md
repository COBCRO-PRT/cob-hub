# Benchmark e escada de degraus do Placar

Decidido com o Matheus em 04/11/2026. Este documento é a fonte da verdade; o código segue o que está aqui.

## Por que existe

A meta de volume ("135 contatos no mês") depende da verba do cliente e por isso precisava de reunião com ele.
A COB quer meta interna, medida, por setor, que mova a empresa sem depender dessa reunião. A régua passa a
ser o **custo por resultado** (ou o retorno, no e-commerce), que não depende de verba, comparado com o mercado.

## Grupo e tipo de resultado

Todo cliente de mídia tem dois rótulos em `placar_clients`:

| Campo | Valores | Para quê |
|---|---|---|
| `sector` | `escola-idiomas`, `clinica`, `veicular`, `servico-local`, `imobiliaria`, `ecommerce`, `b2b`, `industria`, `eventos`, `turismo`, `educacao`, `social` (sem mídia) | Com quem o cliente é comparado |
| `result_kind` | `lead` (formulário ou conversão), `conversa` (mensagem no WhatsApp ou Direct), `venda` (reais vendidos), vazio (sem mídia) | Custo de conversa e custo de lead são ordens diferentes; nunca se comparam |

O eixo principal é o tipo de resultado; o setor é o segundo. Grupo = `sector` + `result_kind`.

`ads_meta` e `ads_google` guardam o id da conta de anúncio de cada cliente (a leitura automática usa isso).

## Custo por resultado (a nova leitura)

Cada lançamento (`placar_entries`) passa a ter `spend` (gasto Meta + Google na janela do lançamento) e
`detail` (gasto e resultado por plataforma, para separar Meta de Google).

Para o cliente na semana W, sobre a mesma janela de 4 semanas da nota:

- `lead` e `conversa`: custo = soma do gasto ÷ soma dos resultados.
- `venda`: retorno = soma das vendas ÷ soma do gasto (ROAS).
- Sem gasto ou sem resultado na janela: sem leitura de degrau (o cliente continua com nota normal).

## As referências

Tabela `placar_benchmarks`, uma linha por grupo e plataforma, com a curva p25 / p50 / p75 / p90:

| Plataforma | De onde vem | Atualiza |
|---|---|---|
| `meta` | Coorte da própria Meta (anunciantes do mesmo setor e objetivo), lida pelo conector de Meta Ads do Claude. Só existe para as contas que a Meta já liberou (04/11: The Joy Matriz, Santana, Vila Prudente e Cave Antiga). | Rotina mensal "Curva da Meta para o placar" (claude.ai/code/routines, dia 1 às 8h BRT, conector Meta-ADS) que grava em `POST /api/placar/benchmarks` com o `BENCHMARK_TOKEN` (Vercel). A linha guarda a data da leitura. |
| `google` | A Google não publica coorte por API. A referência é a própria carteira COB no Google (quartis do grupo) até existir fonte melhor | Calculada ao vivo |
| `cob` | Quartis da carteira COB no grupo, últimas 12 semanas, só clientes com gasto e resultado | Calculada ao vivo, nunca gravada |

Estudos públicos (WordStream/LocaliQ 2025, blogs brasileiros) entram só como faixa de sanidade no Modelo de
Gestão. Divergem demais entre si para virar meta.

Nenhum degrau pode ficar acima do teto econômico do cliente (CPL máximo = CPA máximo × taxa de fechamento,
regra da skill google-ads-cob). Quando o teto é menor que o degrau, o teto manda e a nota fica em "a revisar".

## A escada

| Degrau | Custo (lead, conversa) | Retorno (venda) |
|---|---|---|
| Ouro | ≤ p25 do mercado | ≥ p75 do mercado |
| Prata | ≤ p50 do mercado | ≥ p50 do mercado |
| Bronze | ≤ mediana da COB no grupo | ≥ mediana da COB no grupo |
| Abaixo | o resto | o resto |

- Mercado = linha `meta` do grupo quando existe; senão, a curva da COB no grupo faz as vezes (Prata = p25 da COB,
  Ouro = "a medir").
- Grupo com menos de 3 clientes com leitura: a curva da COB geral do mesmo tipo de resultado (todos os setores) faz as
  vezes da curva do grupo, marcada "COB geral" na tela. Sem leitura nenhuma, "a medir".
- Cliente novo entra em Bronze no dia 1, com a meta de volume = verba prevista ÷ mediana do grupo.
- **Meta automática** (04/11): cliente com `meta_auto` e `budget` (verba mensal prevista, Meta + Google) tem a meta
  de volume recalculada todo dia 1 (`/api/placar/cron/metas`, Vercel Cron 09h BRT): verba ÷ custo-alvo do próximo
  degrau acima do atual (venda: verba × retorno-alvo). Quem está em Ouro mira o próprio Ouro. A nota de meta diz a
  conta feita e a data; `meta_review` recebe o resultado da conta (acende quando a régua passa do dobro do entregue,
  veja "Metas desafiadoras"). `?dry=1` só calcula.
- **Piso da meta automática** (11/11, pedido do Matheus: "metas desafiadoras, coerentes e de empresa séria"): a meta
  nunca fica abaixo do que o cliente já faz com a verba, mais 10% (verba ÷ custo atual × 1,1; venda: verba × retorno
  atual × 1,1). Antes, quem já custava menos que o Ouro ganhava meta pelo custo do Ouro e batia a meta sem esforço
  (Expresso Placas: meta 240 com 878 contatos no mês). A nota de meta diz "já faz R$ 4,65, meta 10% acima".
  E um teto: a meta sobe no máximo 50% sobre o que o cliente faz hoje com a verba, um degrau de cada vez
  (BeeMon a R$ 161 por lead viraria meta 14x maior mirando Bronze). Sem leitura ainda, vale só a régua do degrau.
- Meta manual acima da régua é mantida como está, com `meta_auto` desligado, para a régua não baixar meta que o
  dono assumiu com o cliente (Cave Antiga R$ 12.500, Brisa loja R$ 18.000).
- A escada recalcula a cada trimestre junto com os Rocks. No meio do trimestre a referência não muda.
- A meta do trimestre de cada cliente é **subir um degrau**. Quem está em Ouro é cobrado em volume.

## Metas desafiadoras (03/12/2026)

Pedido do Matheus em 02 e 03/12/2026. A meta do dia 1 deixa de ser só a régua: em regra nunca fica abaixo do que o cliente
entregou nas últimas 4 semanas mais 20%. Exceções: meta em taxa (e-commerce com `meta_mode = taxa`) não tem esse
piso; janela sem leitura também não (vale a régua); e a meta é multiplicada por dias de atendimento ÷ total do mês,
então pode ficar abaixo. Código em `src/lib/placar/regua.ts` (regra pura) e
`src/lib/placar/metas.ts` (cron, nota e semana base).

Constantes (`regua.ts`):

| Constante | Valor | O que faz |
|---|---|---|
| `STRETCH` | 1,1 | Quem já faz melhor que o degrau mirado recebe meta 10% acima do que faz hoje (a régua) |
| `CAP` | 1,5 | A régua sobe no máximo 50% sobre o que o cliente faz hoje com a verba |
| `CHALLENGE` | 1,2 | O piso desafiador: 20% acima do entregue nas 4 semanas |
| `REVIEW_RATIO` | 2 | Régua acima de 2x o entregue acende "meta a revisar" |
| `EVENT_MONTHS` | maio e novembro (5 e 11) | Meses de evento (Dia das Mães e Black Friday) |

**A regra.** A meta do mês é o maior entre a régua e o piso, proporcional aos dias de atendimento:

- Régua = `round(verba × taxa)` da escada, com `STRETCH` e `CAP` (`ladderRate`), no mínimo 1.
- Entregue = soma dos resultados das semanas com leitura na janela de 4 semanas, levada a 4 semanas
  (`soma × 4 ÷ semanas com leitura`). Piso = `round(entregue × CHALLENGE)`.
- Meta = `max(1, round(max(régua, piso) × dias ÷ total))`.
- Meta de e-commerce em taxa (`meta_mode = taxa`) não tem piso: o que foi entregue não se soma. Sem leitura na janela
  também não há piso, e vale a régua.
- A janela termina no domingo da semana base (a última semana fechada; no e-commerce, veja abaixo).

**Semana base do e-commerce.** Cliente de venda (ROAS) não usa a janela de um mês de evento: a semana base volta uma
semana por vez até que nenhuma das 4 semanas da janela caia em maio ou novembro (`baseWeek`, no máximo 26 voltas).
Uma semana pertence ao mês da sua quinta-feira (`isEventWeek`). A escada do e-commerce também é lida nessa semana
base. Os outros tipos de resultado usam a última semana fechada.

**Dias de atendimento.** O pedido do mês pode trazer um intervalo de atendimento (`service_from`, `service_to`,
veja docs/placar-pedido-cliente.md). A meta é multiplicada por `dias ÷ total` do mês (`serviceDays`); datas fora do
mês são recortadas, e sem datas vale o mês inteiro.

**Meta a revisar.** Quando a régua passa de `REVIEW_RATIO` vezes o entregue, quase sempre a verba do placar está
maior que o gasto real. O cron continua gravando o número (a régua ou o piso, o que vencer) e marca `meta_review`
na ficha; o número não muda por causa da marca. O entregue usado na conta é o das 4 semanas, sem o desconto dos dias.

**A nota que o cron grava.** O cron e o ajuste de verba do pedido do cliente (`autoMetaNow`, em `metas.ts`) gravam a `meta_note`: texto abaixo, depois `, <data de hoje em São Paulo>`. A parte da regra
diz quem venceu:

- Piso venceu: "Meta automática: entregue nas 4 semanas até DD/MM (N) +20% (F), acima da régua (R)". DD/MM é o
  último dia da janela, o domingo da semana base.
- Régua com `STRETCH`: "Meta automática: já faz X com a verba de R$ V, meta 10% acima do que faz hoje".
- Régua pelo degrau: "Meta automática: verba R$ V × retorno-alvo X (degrau)" (venda) ou
  "verba R$ V ÷ custo-alvo X (degrau)".

Depois vêm, separados por "; " e nesta ordem, só os que se aplicam: "D de T dias de atendimento", "base sem mês de
evento: 4 semanas até DD/MM" (a base andou para trás) e, por último, "a régua passou do dobro do entregue (N):
conferir a verba do placar contra o gasto real".

**Dry-run.** `scripts/metas-dry-run.ts` calcula o que o cron escreveria e nunca grava nem fala com o banco. Lê
`clients.json`, `entries.json`, `benchmarks.json` e `pedidos.json` de uma pasta (cada um como lista ou como
`{ rows: [...] }`; dumps só de leitura, fora do repo, porque têm dado de cliente). Comando (Deno):

```
deno run --unstable-sloppy-imports --no-config --allow-read --allow-env scripts/metas-dry-run.ts <pasta> [AAAA-MM] [segunda-fechada]
```

Sem mês e semana, usa o mês corrente e a última semana fechada. Imprime, por cliente: meta de e a meta para, semana
base, REVISAR, régua, piso e nota; depois lista os clientes de resultado ativos com `meta_auto` desligado, que o
cron não mexe. O mesmo cálculo roda no servidor em `/api/placar/cron/metas?dry=1` (com `&mes=AAAA-MM` para simular
outro mês, só com `dry=1`).

**Dezembro de 2026.** O Matheus definiu 22 metas à mão em 03/12 com esta regra. O código reproduz exatamente as 21
que não tinham exceção. A exceção conhecida é a brisa-esportes: o código dá cerca de R$ 55,7 mil, a partir da semana
base 2026-10-26, com a marca de revisão; o valor à mão foi 17.122, por decisão dele. Na simulação de dezembro quatro
clientes saíram marcados para revisão: brisa-esportes, klein, azua e cia-das-agulhas.

**Em aberto (decisões do Matheus, em 03/12/2026).**

- O cron deve manter a meta anterior quando a marca de revisão acende? Hoje ele grava o número da conta e marca.
- Dezembro conta como mês de evento no e-commerce? Hoje `EVENT_MONTHS` tem só maio e novembro.
- cave-antiga e lestate estão com `meta_auto` ligado: o cron de janeiro recalcula as metas que foram definidas à mão.
- A contagem de leads do Google na função `placar-pull` do Sentinel soma toda conversão da conta (inclusive as de
  direção), o que infla o entregue-base dos clientes de Google e, com ele, o piso.

## No jogo

- O fechamento da rodada grava o degrau do cliente em `placar_rodada.tier` (`ouro`, `prata`, `bronze`, `abaixo`, vazio).
- **Subiu de degrau** em relação à última rodada fechada em que tinha degrau: +3 pontos para o dono.
- Conquistas: **Degrau acima** (subir um cliente de degrau) e **Ouro** (fechar uma rodada com um cliente em Ouro).
- Missão da semana: "subir para Prata: custo precisa cair de R$ 18 para R$ 6". A conta usa a mesma régua.
- Meta do time no trimestre: carteira com leitura de degrau e nenhum cliente em Abaixo por 4 rodadas.
- **Gatilho** (04/11): cliente em Abaixo por 4 rodadas fechadas seguidas, e que não está vermelho (o vermelho já tem a
  sua), ganha no fechamento a tarefa "🟠 Plano de degrau: <cliente>" na mesma lista do ClickUp, dono = dono do
  cliente, 72h, com o que falta para Bronze e um plano de custo. Uma aberta por cliente (`placar_tasks`).

## Leitura automática (o sistema se move sozinho)

- Função `placar-pull` no projeto Supabase do iHub (mesmo banco do placar), agendada toda segunda às 09h BRT
  (12h UTC), antes do fechamento das 10h.
- Para cada cliente ativo com `ads_meta` ou `ads_google`, lê a semana anterior (segunda a domingo) pela API
  direta (`_shared/ads-direct`), soma por `result_kind` e grava `placar_entries` `<cliente>_<semana>` com
  `weeks = 1`, `value`, `spend`, `detail` e `source = 'auto'`.
- `conversa` soma `onsite_conversion.messaging_conversation_started_7d`; `lead` soma `lead` + `offsite_conversion.fb_pixel_lead`
  do Meta e `conversions` do Google; `venda` soma `action_values_purchase` do Meta e `conversions_value` do Google.
- Lançamento feito à mão (`source = 'manual'`) nunca é sobrescrito pela leitura automática.
- Conta sem permissão ou com erro não grava nada e fica listada no retorno da função (nota no cliente).

## Na tela

- Placar: coluna "custo" (R$ por resultado ou retorno em x) com o chip do degrau ao lado da nota.
- Ficha do cliente: régua do mercado com p25, p50, p75 e o marcador da COB; "falta R$ X para o próximo degrau".
- Rodada: KPI "degraus subidos na rodada" e as duas conquistas.
- Início: "clientes em Prata ou Ouro" na carteira.
