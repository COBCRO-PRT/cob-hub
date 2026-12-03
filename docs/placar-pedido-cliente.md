# Pedido do cliente: o resultado que ele quer no mês seguinte

Decidido com o Matheus em 11 e 12/11/2026. Este documento é a fonte da verdade; o código segue o que está aqui.

## Para que serve

Hoje a meta nasce da régua da COB (docs/placar-benchmark.md) e o cliente não participa. A Sayuri escrevia o que o
cliente dizia na reunião, sem controle. Aqui o cliente diz o que quer, por escrito, uma vez por mês, e o dono responde
com a conta na mão. A nota do cliente, que ninguém pedia, vem junto.

O pedido **não vira meta**. A meta continua sendo a da régua por setor, controlável pela equipe. O dono ajusta a
verba, e o sistema recalcula a meta pela régua, ou responde o que seria preciso para chegar lá. Essa resposta é a
conversa de meta que não acontecia.

## O link

- Um link por cliente, sem login: `/meta/<id do cliente>/<código>`.
- O código são os 10 primeiros caracteres do HMAC-SHA256 de `meta:<id>` com `HUB_SESSION_SECRET`. Não existe coluna
  nova nem token para guardar; trocar o segredo invalida todos os links.
- Código errado ou cliente inativo: página "Esse link não vale mais." e "Fale com a Colombo Media e peça um link novo." A página
  do cliente abre sem a casca do hub (menu, jogador): `SEM_CASCA` no Shell.
- O dono copia o link na ficha do cliente ("Copiar link do pedido") e manda à mão pelo WhatsApp por volta do dia 25.
  Não há disparo automático (decisão de 12/11).
- O proxy libera `/meta/` e `/api/placar/pedido` sem login. Nada mais.

### Link curto do Sentinel (03/12/2026)

`/meta/s/<uuid do Sentinel>?mes=AAAA-MM&leads=N`, para o relatório do Sentinel apontar para a página sem carregar o
código HMAC (`src/app/meta/s/[sid]/page.tsx`, `src/lib/placar/pedido-link.ts`).

- Valida o `<uuid>` (formato de uuid, maiúsculas aceitas), procura o cliente por `client_id` com o uuid em
  minúsculas, exige cliente ativo e calcula o código do link. Qualquer falha mostra a mesma página "Esse link não
  vale mais.", sem dizer qual passo falhou nem se o uuid existe.
- Redireciona para `/meta/<id>/<código>`. Se `mes` e `leads` forem válidos, vão junto na query
  (`?mes=AAAA-MM&leads=N`); se não, o redirect vai sem eles e a página abre só com as perguntas de sempre.
- `mes` vale quando é um dos dois meses antes do corrente, no horário de São Paulo. `leads` vale quando é um
  inteiro de 0 a 100000, de 1 a 6 dígitos. Qualquer outra coisa some do redirect, sem erro.
- A página da meta não confia no redirect: refaz a mesma validação de `mes` e `leads`, e só pergunta o retorno
  quando o cliente é `lead` ou `conversa`.

## A página do cliente

Celular primeiro: o cliente abre pelo WhatsApp. Uma tela, perguntas numeradas, um minuto. Layout de 12/11
("vamos melhorar esse layout"): logo e o mês num chip no topo, nome do cliente em legenda, título em `type-display`
sem o ano, a referência numa faixa própria (rótulo à esquerda, número em `metric-sm` à direita), perguntas em frase
com índice apagado (não em rótulo maiúsculo), campo do número com "R$" como prefixo e a unidade como sufixo, nota
de 0 a 10 em botões (uma linha no computador, duas no celular, 44px de altura, "ruim" e "ótimo" nas pontas),
texto livre em 3 linhas e o botão "Mandar para a Colombo Media" com "Leva um minuto. <Dono> responde até o dia 1." embaixo.

- Cabeçalho: logo da Colombo Media e o nome do cliente. Título: "O que você quer de resultado em dezembro?" (mês seguinte ao atual).
- Referência neutra, sem a meta da COB: "Nas últimas 4 semanas foram 288 contatos." É a mesma conta da nota
  (janela de 4 semanas até a última rodada fechada), na unidade da ficha; em reais, "R$ 794 em vendas". Sem leitura:
  "ainda sem período fechado". Leitura zero conta como sem leitura: "R$ 0 em vendas" não aparece.
- As perguntas, em ordem (`src/components/placar/PedidoForm.tsx`). A numeração começa em 1 e a de retorno, quando
  aparece, desloca as outras em uma:
  1. Só quando há retorno (veja abaixo): "Em novembro chegaram 8 contatos pelos anúncios. Quantos foram..." (mês e
     total vêm do link), com seis contadores inteiros: "Fora do perfil (fornecedor, vaga de emprego, engano, outra
     cidade)", "Sem resposta (não respondeu ou parou no meio)" (e, recuada logo abaixo, "Desses, quantos nem chegaram
     ao comercial?"), "Orçamento enviado", "Acharam caro e não fizeram contraproposta", "Em negociação" e "Fechado".
     Embaixo, o total corrido "N de M". Vazio conta como zero.
  2. Obrigatória: "Que resultado você quer em dezembro?" Número e a unidade da ficha (`meta_label`: "contatos",
     "R$ em vendas", "candidatos"); sem unidade na ficha: "resultados". Quando a ficha tem unidade do negócio
     (`sale_unit`), a pergunta vira "Quantas matrículas vocês querem em dezembro?" (a unidade da ficha no lugar de
     "matrículas") e o sufixo do campo é essa unidade.
  3. "Vocês atendem o mês inteiro?" com "Sim" e "Não". Em "Não" aparecem "De" e "a", duas datas dentro do mês pedido.
  4. Obrigatória: "De 0 a 10, como foi o mês que passou com a Colombo Media?" Se mandar sem nota: "Escolha uma
     nota de 0 a 10 para o mês que passou." (aviso só da página, no navegador; o servidor responde "A nota vai de 0 a 10.")
  5. Opcional, até 500 caracteres: "O que muda no seu negócio no mês que vem?" (dica: "Promoção, estoque, férias,
     lançamento. Pode deixar em branco.").
- **Quando cada uma aparece.** O bloco de retorno (pergunta 1) só aparece quando o cliente tem `result_kind` `lead` ou
  `conversa` e o link trouxe `mes` válido (um dos dois meses antes do corrente, horário de São Paulo) e `leads`.
  Reabrir o link traz de volta os números já gravados daquele mês. A pergunta com a unidade do negócio só vale quando
  o cliente tem `sale_unit`; sem ela, o pedido é no resultado da mídia.
- Mandar: botão "Mandar para a Colombo Media"; depois "Recebido." em `type-display` e "<Dono> responde até o dia 1. Se
  mudar de ideia, abra este link de novo e mande outro número." Mandar de novo no mesmo mês substitui o pedido anterior
  (a resposta do dono sobrevive em certos casos, veja abaixo).

### O que o servidor valida (`src/lib/placar/pedido-input.ts`)

Erros voltam ao cliente com a copy exata:

- Resultado pedido vazio, não numérico ou negativo: "Diga o resultado que você quer, em número."
- Nota fora de 0 a 10 ou ausente: "A nota vai de 0 a 10."
- Mês do pedido: a página manda o mês que mostrava em `month` (AAAA-MM). Se ele já não é o mês seguinte ao atual,
  o servidor responde 409 "Esse mês já virou. Recarregue a página." e não grava nada; formato inválido dá 400.
  Sem o campo (página aberta antes do deploy), vale o mês do servidor (`requestMonthError`).
- Atendimento parcial sem uma das datas: "Diga de que dia a que dia vocês atendem em dezembro de 2026."
- Data que não existe ou fora do mês pedido: "As datas precisam estar dentro de dezembro de 2026."
- Início depois do fim: "A data de início vem antes da data de fim." Um intervalo de um dia só (início igual ao fim) vale.
- Mês do retorno fora dos dois meses antes do corrente (o mês virou com a página aberta): "Esse mês já fechou.
  Recarregue a página."
- Contador que não é inteiro de 0 para cima: "Use números inteiros, de 0 para cima."
- "Nem chegaram ao comercial" maior que "sem resposta": "Os que não chegaram ao comercial entram em sem resposta:
  não podem ser mais que eles."
- Soma passando do total de contatos (fora do perfil, sem resposta, orçamento, caro, negociação e fechado; os que não
  chegaram ao comercial ficam de fora, são parte de "sem resposta"): "A soma passou dos N contatos do mês."
- Corpo sem os campos novos vale como antes: mês inteiro, resultado da mídia, sem retorno. `wanted_kind` só vira
  "business" quando o cliente tem `sale_unit`; senão fica "result".
- O retorno de um mês (`placar_outcomes`, id `<cliente>_<AAAA-MM>`) reenviado atualiza a linha e guarda o `created_at`.
- Copy passa pela régua anti-IA antes de publicar.

## O que acontece com a resposta

- Tabela `placar_pedidos` (supabase/placar-pedidos.sql, aplicada à mão pelo Matheus, nunca `db push`):
  `id` (`<cliente>_<AAAA-MM>`), `client`, `month` (AAAA-MM do mês pedido), `wanted_value`, `wanted_label`, `score`,
  `note`, `created_at`, `answered_at`, `answer`, `accepted` (bool). No arquivo local, chave `pedidos`. A jornada
  (03/12/2026) acrescenta `service_from`, `service_to` e `wanted_kind` (veja "SQL da jornada").
- **A resposta do dono não some ao reenviar.** Quando o cliente manda de novo no mesmo mês, `answer`, `answered_at`
  e `accepted` ficam se o número pedido e o tipo (`wanted_kind`, resultado ou unidade do negócio) não mudaram. Se
  algum dos dois mudou, a resposta era para outro número e sai (`answered_at` nulo, `answer` vazio, `accepted` falso).
  Mudar só a nota, o texto ou as datas não limpa a resposta (`mergePedido`).
- A nota vira o lançamento de **nota do cliente** da última semana fechada: o campo `client_score` entra no lançamento
  da semana, mantendo o número que já estava lá. É a nota que segura a nota do Placar e que o setor Social exige.
- Ficha do cliente, bloco "Pedido do cliente para dezembro": "350 contatos · nota 8 · 'promoção de Natal'", a meta da régua ao
  lado e a **verba que a régua pediria** para o número do cliente (pedido × custo-alvo do degrau mirado; venda: pedido
  ÷ retorno-alvo), arredondada para cima de 10 em 10. Dois caminhos:
  - Duas linhas novas no bloco: "Atende de DD/MM a DD/MM: D de T dias. A meta do mês já desconta." (só quando o
    cliente informou o intervalo; o desconto é `dias ÷ total`, docs/placar-benchmark.md) e, quando o pedido veio na
    unidade do negócio, "A conta de verba para essa unidade usa o retorno dos contatos e entra na próxima fase."
    Nesse caso a linha da verba que a régua pediria não aparece, porque a conta é em contatos, não em unidade do
    negócio.
  - **Ajustar a verba e recalcular**: a verba da ficha muda, `meta_auto` liga e a meta é recalculada na hora pela
    régua (`adjustBudgetMeta`). Marca `accepted` e grava em `answer` "Verba ajustada para R$ X. Meta pela régua: N".
    A meta gravada na ficha é a do mês corrente, com os dias de atendimento desse mês, como o cron faria; o número
    do texto ao cliente é o do mês do pedido, só calculado. A nota da meta (`meta_note`) é gravada nesse caso também.
  - **Manter a régua e responder**: campo de texto com a resposta que o dono vai mandar ao cliente ("Para 350
    contatos ao custo de hoje precisa de R$ 4.000 de verba"). Grava `answer` e `answered_at`. O envio ao cliente é
    pelo WhatsApp, à mão.
- **O pedido nunca vira meta** (Matheus, 12/11: "manter o padrão de metas que puxamos, por setor, playbook, e quero que
  o sistema calcule pela regra"). A meta é sempre a da régua do setor (docs/placar-benchmark.md); o único botão do dono
  é a verba. Cliente fora da régua (sem setor, tipo ou leitura) só tem o caminho da resposta em texto.
- Rodada: cliente com pedido do mês sem `answered_at` ganha a missão **Responder o cliente** (+1), que fecha quando o
  dono responde. Vale o mesmo que a leitura: é trabalho de gestão, não de resultado.
- Pedido não respondido até o dia 1: continua na ficha e na missão até ser respondido. Não some.

## Ficha do cliente: "Como o cliente conta venda"

Campo novo na ficha (`sale_unit`, `PlacarDialogs.tsx`): texto de até 40 caracteres, por exemplo "matrículas" ou
"evento fechado". Vazio significa que o pedido é em contatos. Só vale para `lead` e `conversa`: ao salvar a ficha, o
campo vai vazio quando o tipo de resultado é outro (ou o cliente é projeto), então trocar o tipo de resultado limpa
a unidade. Dica na tela: "Matrícula, evento fechado, venda. Vazio: o pedido é em contatos."

## SQL da jornada (`supabase/placar-jornada.sql`)

Idempotente, aplicado à mão pelo Matheus, nunca `db push`. Acrescenta:

- `placar_pedidos`: `service_from` (date), `service_to` (date) e `wanted_kind` (texto, padrão `result`, só aceita
  `result` ou `business`).
- `placar_clients`: `sale_unit` (texto, padrão vazio).
- Tabela `placar_outcomes`: o retorno dos contatos por cliente e mês, com contadores não negativos e a regra
  `not_reached_sales <= no_reply`, ligada a `placar_clients`, com RLS ligada e sem policy (só a service role).

**Precisa estar na produção ANTES do deploy deste código.** Sem as colunas, salvar um cliente ou um pedido falha.

## Fora do escopo

- Disparo automático do link (WhatsApp, e-mail).
- Mostrar a meta interna da COB ao cliente.
- Histórico de pedidos na tela (fica no banco; a ficha mostra só o mês corrente e o seguinte).

## Verificação antes de dizer pronto

- Local, no Chrome real: abrir `/meta/azua/<código>` sem login, responder, ver o bloco na ficha, aceitar como meta e
  ver a meta mudar; responder "manter a régua" e ver a missão fechar na Rodada. Código errado dá a página de link
  inválido. Largura 390px sem rolagem lateral. Console limpo.
- Produção: mesma rota com um cliente real, depois do SQL aplicado. Link curto: `/meta/s/<uuid>?mes=AAAA-MM&leads=N`
  só com GET (sem enviar o formulário) redireciona e mostra as perguntas; uuid errado mostra a página de link inválido.
