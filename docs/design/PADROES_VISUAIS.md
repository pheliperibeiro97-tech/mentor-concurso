# Padrões visuais decididos (ler antes de revisar qualquer tela)

Decisões do usuário que valem para o app inteiro. Ao revisar ou criar uma tela, siga-as; para mudar uma, peça ao usuário.

## Cor dos botões (07/12/2026)

| Estilo | Classe | Quando usar | Exemplos |
|---|---|---|---|
| Verde forte | `btn btn-ia` (ou `btn-primary` para ação do app que fecha um fluxo) | A **principal ação de IA** da tela (uma por tela) | «Explicar com IA» (resumo da semana, Acompanhamento), «Gerar com IA» |
| Verde claro | `btn btn-soft` | **Ações do app** (cálculos determinísticos, sem IA), mesmo que tenham o nome «Mentor» | «Mentor ▾» do Planejamento (Montar a semana, Sugerir avulsas), «Adicionar tarefas» |
| Discreto com ✦ | `btn btn-ghost btn-sm` + ícone `sparkles` | **IA secundária** dentro de um painel, que só comenta ou refina uma proposta | «Refinar com IA» (proposta da semana, sugestões de avulsas) |

O nome «Mentor» não define a cor: o que define é se a ação usa IA e se é a principal da tela.

## Ícone de informação (07/12/2026)

- Padrão único: o **«i»** (ícone `info`). O «?» antigo (`defMetrica`) foi substituído.
- Em código: `dicaInfo(texto, { assunto })` (ui.js). `defMetrica()` devolve o mesmo «i» com o texto do glossário. Dentro de `<label>`, o rótulo precisa de `for=` para o «i» não virar o controle do rótulo.
- O «i» é um controle: recebe foco pelo teclado, tem foco visível e rótulo para leitor de tela, abre a dica no foco e no toque, e fecha com Esc ou ao sair.
- Fica **colado ao título** que explica, não empurrado para a direita.

## Ordenar tarefas (07/12/2026)

- **Avulsas** («Minha ordem»): no computador, só arrastar; as setas ↑ ↓ aparecem só no toque. Não pôr setas no computador.
- **Tarefas com dia**: a ordem dentro do dia é manual (arrastar dentro do dia; setas no toque; Alt+↑/↓ no teclado). Mover para outro dia é outra ação (arrastar para outro dia, «Agendar»), separada da ordenação.

## Largura das telas (09/12/2026)

- **Uma largura só para todas as telas**, a de `.content`, alinhada à barra do topo. Não criar `max-width` por rota (`.content[data-rota=…]`) nem no bloco raiz da tela.
- O espaço da barra de rolagem fica sempre reservado (`scrollbar-gutter: stable`): tela curta e tela longa têm a mesma largura.
- Em tela larga, reorganizar em colunas; quem se limita é o **texto corrido** (no Mentor, `--mt-leitura`, 72ch), não a tela.
- A página nunca rola: rolam o conteúdo (`.content`) e o menu (`.nav`), cada um por dentro.
- **Barra fixa embaixo**: encosta na borda, opaca e depois do último item; o recuo inferior é dela, não da tela.
- Texto que vem do usuário (nome de arquivo, questão, cartão, lei) quebra em qualquer ponto (`overflow-wrap: anywhere`): endereço não tem espaço.
- **Modo foco**: os botões flutuantes têm espaço próprio, fora da área que rola (faixa embaixo no celular em pé; margem lateral no computador e no celular deitado). Recuo só no fim da rolagem não basta: no meio dela o botão cobre o texto. No celular, só o palco rola, não o cartão (exceções: cartão do simulado e flashcard). `e2e-foco-flutuantes.mjs` percorre a rolagem inteira.
- **Avisos no modo foco**: o aviso fica no fim da área de leitura, que encolhe enquanto ele dura (`ajustarAvisosFoco`, em ui.js). No toque, a dica de um botão não abre sobre a questão; a do rodapé abre abaixo dele. Rodapé com botões (`.lf-barra`, `.cl-barra`) aparece também no toque; só a legenda de teclas some. `e2e-foco-acoes-avisos.mjs` cobre os três casos.
- `e2e-largura.mjs` mede todas as telas, vazias e preenchidas (`popular-cheio.mjs`).

## Blocos de página

- Planejamento é **plano** (seções sobre o fundo, com título e divisória), sem cartões brancos soltos.
- Acompanhamento é painel: cartões só onde há indicador; detalhes em expansíveis com resumo de uma linha visível, sem cartão dentro de cartão.

## Controles do app, nunca os do sistema (08/12/2026)

- **Escolher um item** (disciplina, tópico): `campoEscolhaHTML()` abre a lista do app (`escolher`). O `<select>` só fica onde a lista própria (lista-escolha.js) já o substitui ao abrir.
- **Data**: `escolherData()` (mês navegável, teclado: setas, PageUp/PageDown, Enter, Esc), não o calendário do sistema.
- **Períodos curtos** (7 · 14 · 30 · 90 dias; Hoje · 7 dias · Mês · Tudo): segmentos `.seg`. Com `.seg-linha`, ficam numa linha só também no celular.
- **Marcar opções** numa janela: o item de escolha do app (`.escolha-item.escolha-check`).
- **Uma opção entre poucas** numa janela (ex.: opções de impressão, `opcoesImpressao`): linha `.op-radio` com borda, círculo desenhado pelo app (o `<input type=radio>` nativo continua por baixo: setas e leitor de tela), a linha escolhida em destaque (`--primary-soft`) e altura mínima de 44px. Mesma linguagem das caixas de marcar (08/12/2026). No alto contraste do Windows (`forced-colors`) volta o rádio nativo e a linha escolhida ganha borda de 2px em `Highlight`: fundos e imagens de fundo somem nesse modo, e com eles sumia a escolha.
- Janelas que não precisam de tela cheia abrem com `semTelaCheia`.

## Acompanhamento (08/12/2026)

- Ordem: «O que fazer agora» (até 3 ações com link) → indicadores (cada um com link para onde se age) → Metas e Revisões → resumo da semana → Constância («Ver mês» abre o calendário) → blocos temáticos → histórico com as anotações.
- Bloco expansível: linha-cartão (`.acp-bloco`) com ícone, título, **resumo de uma linha visível fechado** e seta à direita; todos começam fechados. Bloco sem dado não aparece.
- «A semana» é a do Planejamento (segunda a domingo) no indicador, nas metas e no resumo.
- Impressão: cada parte da tela pertence a uma seção só (`data-print` único, nunca aninhado); gráficos como imagem; nenhum controle no papel; o papel usa as cores do tema claro.

