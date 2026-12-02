// Central de novidades: UM lugar discreto (sino no topo) para "o que há de novo".
// Anti-modal-fatigue (lição da auditoria): nada de modais empilhados nem tour de N
// passos — badge silencioso quando a versão instalada é mais nova que a última vista.
import { APP_VERSION } from "./erro-log.js";
import { esc } from "./util.js";
import { abrirJanela } from "./ui.js";

// Changelog (mais recente primeiro). Cada versão: { v, data, itens:[...] }.
export const NOVIDADES = [
  {
    v: "0.24.0",
    data: "dezembro/2026",
    titulo: "Revisão de coerência: letras, menus, chat, resumo completo e Caderno",
    itens: [
      "Letra única no app inteiro: menus, opções e o seletor de concurso usavam outra fonte; agora tudo é Inter, alinhado à esquerda.",
      "Sinais de «+» e travessões saíram do texto: ações dizem o verbo («Adicionar tarefa», «Adicionar caderno»).",
      "Chat do Mentor ocupa a coluna da direita, da barra até a base, igual na tela Mentor IA; sugestões alinhadas e «O que o Mentor pode fazer» recolhível.",
      "Hoje: clicar numa tarefa põe em foco e mostra a observação (com links), o tópico e o dia; a sugestão diz qual tópico cai na banca; Gerar questões pergunta o formato; Aproveitamento mostra de quantas questões.",
      "Planejamento: o ícone Editar edita tudo, inclusive a observação; «mais» só aparece quando há mais; tarefas sem data se arrastam com o mouse (ou com as setas do teclado na alça); seletor de dia compacto.",
      "Mentor IA: o plano chega desmarcado, com «Selecionar todos»; Panorama em lista; o que o Mentor sabe de você se corrige na linha, inclusive «vale sempre» ou «só por um tempo».",
      "Edital: Dossiê compacto em tabela, com o nome inteiro do tópico; «Revise as classificações» recolhível, com «Manter todos».",
      "Gerar com IA: o resumo pergunta a profundidade (rápida, equilibrado, explicativo, completo), a forma e os extras (quadros, exemplos, pegadinhas, perguntas, mnemônicos) e lê o material INTEIRO, em partes, avisando a cobertura.",
      "Caderno: Enter sai do bloco de código (Shift+Enter quebra a linha dentro), limpar formatação funciona, tamanho de letra, citação menor, bloco recolhível reversível, colagem do Word com tabelas e importação de .docx.",
      "Jurisprudência: «você tem nº N» × «Saiu o nº X · Importar», e «abrir no site», que abre a edição oficial.",
      "«Compilar do acervo» virou parte de «Várias fontes»: flashcards e caderno de erros agora são fontes como as outras. No resumo, dois modos: «Sintetizar com IA» e «Organizar sem IA», que copia TODOS os trechos marcados, na ordem, com a localização (p. N só quando o PDF guarda a página), e diz no topo o que cobriu. Funciona sem IA conectada.",
      "Materiais › ⋯ › «Extrair leis e julgados citados»: o app acha artigos, súmulas, temas, processos e informativos citados no texto (e, com IA, os citados de outro jeito). Você revisa cada um, com o trecho e a localização; só a citação explícita vem marcada. Ao confirmar, entram em Lei Seca/Jurisprudência › Ler › «Referências citadas», sem o texto da norma, até você importar a letra oficial.",
      "Caderno, página e resumo: o caderno reúne páginas; resumo é a página que você gerou (pela IA ou organizada sem IA), com selo de origem e «Ver as fontes».",
      "Menus que não cabem embaixo abrem para cima; caixas de seleção iguais em todas as telas.",
      "Listas de escolha (tipo de bloco, filtros, ordenar, disciplina…) abrem na lista do próprio app, com a mesma letra e cores, e não mais na do sistema; com teclado completo e, nas longas, busca ao digitar.",
      "Níveis do resumo com tamanho previsível: quanto mais fundo o nível, mais o material é lido em partes e mais o resumo cresce; «Explicativo» traz «Por quê» e «Exemplo» em cada regra, e o resumo diz no fim quais leis e julgados citados no material ele não mencionou.",
      "Estúdio de geração mais limpo: o tipo numa faixa, as fontes como parte principal, «Como o resumo sai» em linhas simples e, no rodapé, como o resumo vai sair.",
      "Caderno: a barra de formatação fica presa no topo em páginas longas; o seletor de tamanho mostra o tamanho do trecho onde está o cursor; no celular, o topo da página não corta mais o «Gerar».",
      "Links nas observações das tarefas também quando colados como «www.…», sem o «https://».",
      "Resumo em partes: dá para cancelar no meio (nada é salvo); se uma parte falhar ou demorar demais depois de outras prontas, o que ficou pronto é salvo marcado como INCOMPLETO no título, no selo e no topo; o topo separa o material, o que a IA sintetizou e as leis e julgados mencionados.",
      "Revisão em lote no celular: «Marcar todas» e «Nenhuma» numa linha própria, separados dos filtros.",
      "Referências citadas sincronizam sem duplicar nem perder origem quando dois aparelhos extraem ao mesmo tempo, e não aparecem em aparelhos ainda na versão anterior.",
    ],
  },
  {
    v: "0.20.0",
    data: "dezembro/2026",
    titulo: "Estúdio de geração, janelas de adicionar em abas e paletas de cor",
    itens: [
      "«Gerar com IA» virou uma janela só, em todo o app (Materiais, Caderno, Questões, Flashcards, Mapas, Dossiê, Aulas gravadas e a paleta Ctrl+K): escolha o que gerar (resumo, questões, flashcards ou mapa), de onde (um material, várias fontes (inclusive lei seca e jurisprudência, ou «De um tópico») ou, no resumo, compilar do acervo) e ajuste quantidade, formato e nível só se quiser. A janela lembra a sua última escolha.",
      "Gerar questões pergunta sempre Múltipla escolha ou Certo/Errado, em todo lugar.",
      "Adicionar em abas, uma forma por vez: Flashcards (Um cartão · Vários/Anki · Das minhas questões), Questões (Colar ou arquivo · De um material · Prova oficial), Erros (Um erro · Vários), Tarefas (Na semana · Avulsas), Lei seca (Do Planalto · Colar o texto), Jurisprudência (Informativo STF/STJ · Teses do STJ · Colar, PDF ou material), O que mais cai (IA · Estatística) e Metas (Por estrutura · Intervalo · Livre · Cronograma). Arquivos entram por uma área de arrastar.",
      "O tópico é proposto pelo texto também em Tarefas, Lei seca/Jurisprudência e Metas; a Nova meta já vem com a lei que está aberta no leitor.",
      "Paleta Ctrl+K: «Gerar com IA» e atalhos «Adicionar questões / material / erro / tarefas», «Criar flashcards» e «Importar lei», de qualquer tela (também no celular).",
      "«Montar a semana» individualizado: cada tópico é pesado pelo seu aproveitamento, erros pendentes, dias sem contato, flashcards vencidos e a distância da prova; as durações saem do seu ritmo (páginas por minuto e tempo por questão); tópico que já tem tarefa na semana não se repete; e cada tarefa diz o porquê.",
      "Paletas de cor: Floresta, Azul, Neutra e Ameixa, cada uma com versão clara e escura (Configurações › Aparência).",
      "Edital: Estrutura, Dossiê por tópico e Plano do cursinho com o mesmo visual de card. Ícone do Mentor ao lado do cronômetro no computador; a fila «A confirmar» (vínculos de apostila e questões sem tópico) mora no Edital.",
      "Informativos: STJ volta a funcionar no app instalado; «ler nº N ↗» e «Abrir o original no site» abrem a edição oficial no navegador.",
      "Caderno: aviso «Salvo às HH:MM»; o PDF impresso mantém margens e cores mesmo sem «gráficos de fundo».",
      "Corrigidos: o «Todos» desalinhado nos filtros de Lei seca; o calendário do Acompanhamento centralizado; o cronômetro que saía da faixa ao rolar.",
    ],
  },
  {
    v: "0.19.0",
    data: "dezembro/2026",
    titulo: "Caderno no menu, desfazer completo e formatação de parágrafo",
    itens: [
      "O caderno ganhou nome próprio no menu: «Caderno» (antes «Resumos»). No celular, fica em Mais.",
      "Desfazer e refazer completos no editor (Ctrl+Z; Ctrl+Y ou Ctrl+Shift+Z, e os botões da barra): valem também para os atalhos de bloco, a lista de tarefas, as cores, o alinhamento e os recuos. A digitação é desfeita por trechos, não letra por letra.",
      "Parágrafo: alinhar à esquerda, centralizar, à direita ou justificar; recuo da primeira linha; recuo do parágrafo inteiro (Tab / Shift+Tab). Tudo continua no PDF.",
      "Corrigido: o recuo de um parágrafo comum virava citação depois de salvar.",
    ],
  },
  {
    v: "0.18.0",
    data: "dezembro/2026",
    titulo: "Caderno digital e questões do Qconcursos sem IA",
    itens: [
      "Resumos ganhou a visão Caderno: cadernos e seções à esquerda, páginas à direita, escrevendo direto na página com salvamento automático e busca por título e conteúdo.",
      "Editor novo: títulos, marca-texto e cor do texto, lista de tarefas, citação, destaque, bloco recolhível, divisória, tabela, código e link. Digite / para inserir um bloco, ou use atalhos (# título, - lista, [] tarefa, > citação).",
      "Corrigido: o marca-texto e a cor do texto sumiam ao salvar um resumo.",
      "Resumo gerado (de um material ou de várias fontes) abre como página editável no Caderno (complete, reescreva, marque) e o PDF fica a um toque. Dá para escolher em qual caderno ele nasce.",
      "PDF de questões do Qconcursos (Imprimir → Salvar como PDF) entra sem IA: código, assunto, banca, prova, alternativas e gabarito, inclusive questões Certo/Errado e as que atravessam páginas. Antes, as alternativas repetidas sumiam na leitura do PDF.",
      "Na revisão das questões importadas, o enunciado mantém os parágrafos (antes as palavras grudavam).",
    ],
  },
  {
    v: "0.17.0",
    data: "dezembro/2026",
    titulo: "Gerar a partir de várias fontes, com foco",
    itens: [
      "Materiais › «Gerar de várias fontes» (e o modo «Várias fontes» em Gerar com IA): marque materiais, resumos, notas, aulas transcritas e até arquivos do computador, diga o foco (por exemplo, «prescrição e decadência») e gere um resumo, questões, itens C/E, flashcards ou um mapa mental sobre aquilo.",
      "A IA recebe os trechos que mais falam do foco, de TODAS as fontes marcadas (antes, só um material por vez e só o começo dele). Questões e flashcards são divididos entre as partes, para cobrir a seleção inteira.",
      "O resumo junta as fontes num texto único, avisa quando elas divergem, cita de onde veio cada parte (página da apostila, minuto da aula) e sai com o botão «Salvar em PDF».",
    ],
  },
  {
    v: "0.16.0",
    data: "dezembro/2026",
    titulo: "Jurisprudência em Teses do STJ direto do site oficial",
    itens: [
      "Jurisprudência › Importar › «Uma edição da Jurisprudência em Teses do STJ»: informe o número (ou deixe vazio para a mais recente). As teses chegam separadas, com o ramo, o tema da edição e os precedentes, para revisar antes de adicionar. Teses que o próprio STJ marca como superadas já entram como «superado».",
      "A faixa Informativos ganhou «Teses STJ»: mostra a última edição importada e avisa quando sai uma nova.",
      "Informativos do STF: ADI, ADC, ADO e ADPF voltaram a entrar na categoria «Controle concentrado».",
    ],
  },
  {
    v: "0.15.0",
    data: "novembro/2026",
    titulo: "Informativos do STF e do STJ direto do site oficial",
    itens: [
      "Jurisprudência › Importar › «Um Informativo do STF ou do STJ»: informe o número (ou deixe vazio para o mais recente) e o app baixa a edição do site oficial. Os julgados chegam separados, com tese, processo, órgão, ramo, data e tema, para você revisar antes de adicionar. Sem IA: não gasta cota e não corta edição longa.",
      "No topo da Jurisprudência, a faixa Informativos mostra o último número que você importou de cada tribunal e avisa quando sai um novo («Saiu o nº N · Importar»). O botão «Verificar» consulta os sites na hora.",
      "Se você estuda jurisprudência, o app confere os sites uma vez a cada 12 horas e avisa quando sai um Informativo novo.",
      "A letra da lei direto do Planalto agora funciona também no navegador e no celular (antes era só no app de computador).",
      "Tarefas concluídas no Planejamento ficaram mais legíveis (contraste adequado).",
    ],
  },
  {
    v: "0.14.0",
    data: "novembro/2026",
    titulo: "Visual novo: mais limpo, com o foco no que fazer agora",
    itens: [
      "Visual redesenhado em todo o app: tipografia nova, menos caixas e bordas, cores mais sóbrias e o mesmo cuidado nos temas claro e escuro.",
      "Hoje: um cartão de foco com a tarefa do momento e «Começar agora». O botão não zera mais uma sessão que está rodando ou pausada; nesse caso ele vira «Continuar».",
      "Ao registrar uma sessão da tarefa em foco, o app pergunta «Concluir a tarefa?». Sim: o foco passa para a próxima. Agora não: o foco fica nela. Marcar a tarefa no «Plano de hoje» também passa o foco adiante.",
      "Sem botões flutuando por cima do texto: o cronômetro virou uma pílula no canto superior direito, que mostra o tempo enquanto roda. Lembretes ficam no Hoje e no menu lateral; a conversa com o Mentor, na tela Mentor e na busca (Ctrl K). No celular, a barra de baixo tem Hoje, Plano, Progresso e Mais.",
      "Planejamento com duas visões, Semana e Tarefas, e as tarefas sem data dentro de Tarefas com o botão «Agendar». «Montar a semana» fica no topo; exportar, folgas e limpar, no menu ⋯.",
      "Painel do cronômetro redesenhado: controles centralizados e, no celular, abrindo logo abaixo da pílula.",
      "Funciona com o alto contraste do Windows: barras de progresso e o item escolhido continuam visíveis.",
      "App de computador: a atualização automática voltou a funcionar (desde a 0.10.0 ela não encontrava a versão nova).",
    ],
  },
  {
    v: "0.13.0",
    data: "novembro/2026",
    titulo: "Celular sem botões por cima do texto, mais legível e acessível",
    itens: [
      "No celular, Cronômetro, Lembretes e o Mentor ficam encaixados na barra de baixo, em vez de flutuarem por cima do que você lê. Com o cronômetro rodando, o tempo aparece no próprio botão. A barra ficou com Hoje, Plano, Progresso e Mais; a tela do Mentor IA está no Mais.",
      "No computador, os botões flutuantes ganharam uma faixa só deles: não cobrem mais os cartões da direita.",
      "Android: com o app instalado, o Mentor aparece no «Compartilhar» de outros aplicativos. O texto ou link cai em «Mandar para o Mentor», pronto para mandar.",
      "Mais legível: o texto secundário e os links do tema escuro ganharam contraste (padrão de acessibilidade WCAG AA em todas as telas, nos dois temas). Botões só com ícone passaram a ter nome para leitores de tela.",
      "O que você digita em «Mandar para o Mentor» não some mais se a tela se atualizar sozinha.",
      "O Guia (Onde usar) agora diz o que já foi testado em cada aparelho e o que ainda não, com as limitações conhecidas.",
    ],
  },
  {
    v: "0.12.0",
    data: "novembro/2026",
    titulo: "Aula × material, e transcrição também com a chave gratuita",
    itens: [
      "«Comparar com o material» em cada aula transcrita: o que bate com a apostila, o que só o professor disse (dicas, ênfases), o que só o material traz e onde os dois divergem. Cada coisa mostra a origem (professor disse · material diz · você anotou · IA inferiu), com o tempo da aula e a página conferidos: referência inventada pela IA não aparece.",
      "A transcrição funciona também com a chave gratuita do Google AI Studio. Na primeira vez, o app pergunta qual é a sua chave e explica a diferença: na gratuita não há cobrança, mas o Google pode usar o áudio; na paga, o gasto conta no seu teto. Na gratuita, vai mais devagar para caber na cota, com vários minutos num pedido só. O tipo da chave também fica em Configurações.",
      "A transcrição e as notas aparecem nos seus outros aparelhos (e no chat deles). O áudio continua só no aparelho que gravou.",
      "No chat, cada trecho de apoio diz de onde veio: professor, material, seu resumo ou suas anotações.",
      "Importe M4A de qualquer tamanho e AAC: o app divide em partes de 5 minutos sem perder qualidade. De um vídeo MP4, guarda só o áudio.",
    ],
  },
  {
    v: "0.11.0",
    data: "novembro/2026",
    titulo: "Transcrição das aulas e notas no minuto",
    itens: [
      "«Transcrever» em cada aula gravada: o Gemini, com a sua chave paga, transcreve trecho a trecho, com o tempo de cada frase. Se algo falhar, os trechos prontos ficam e «Continuar» segue de onde parou. Custo estimado: cerca de US$ 0,09 por hora de aula, dentro do seu teto de gasto.",
      "O que a IA não ouviu com segurança (nome, número de lei, artigo, prazo) vem sublinhado para você conferir. Clique no texto para corrigir; clique no tempo para ouvir daquele ponto.",
      "Notas presas ao minuto da aula: «Anotar» no indicador enquanto grava, ou «Anotar neste ponto» enquanto ouve.",
      "O chat do Mentor passa a achar o que o professor disse nas aulas transcritas, com o tempo e o botão «ouvir neste ponto», e diz que é fala do professor, não texto do material.",
      "MP3 e WAV longos importados viram partes de 5 minutos, para tocar e transcrever sem limite de tamanho.",
    ],
  },
  {
    v: "0.10.0",
    data: "novembro/2026",
    titulo: "Aulas gravadas",
    itens: [
      "Nova tela «Aulas gravadas» (grupo Estudo): grave a aula pelo microfone ou importe o áudio (MP3, WAV ou M4A), ouça, dê nome e ligue a um tópico.",
      "A gravação é salva a cada minuto. Se algo interromper (uma ligação, o microfone desligado), você perde no máximo o último minuto, e o app avisa que parou.",
      "Enquanto grava, um indicador fica fixo no topo, em qualquer tela, com o tempo e o botão Parar.",
      "O áudio fica só neste aparelho (não vai para a nuvem). O espaço usado aparece na tela, com limite que você ajusta; 1 hora de aula ocupa cerca de 15 MB.",
      "A transcrição das aulas vem na próxima versão.",
    ],
  },
  {
    v: "0.9.9",
    data: "novembro/2026",
    titulo: "Memorização de lei seca e jurisprudência",
    itens: [
      "A revisão dos flashcards passa a usar o FSRS: os intervalos crescem com os acertos (2 → 11 → 46 → 163 dias), o que você esqueceu volta no dia seguinte e nenhuma revisão é marcada para depois da data da sua prova. A escada antiga (1/7/15/30) continua disponível.",
      "«Gerar cartões de memorização» em cada artigo da Lei Seca e em cada tese: o Mentor propõe, a partir do texto literal, lacunas nos prazos e nas palavras que decidem a questão, continuar de memória, pergunta direta e «palavra que muda o sentido». Você desmarca o que não quiser e cria todos de uma vez.",
      "O texto da lei nunca é reescrito como se fosse lei: a afirmação com palavra trocada avisa que pode estar alterada, e o verso traz o literal.",
      "Jurisprudência com mais de 12 meses sem verificação aparece como «não confirmado», em vez de «vigente». «Confirmei hoje que vale» renova.",
      "Em Flashcards, «Sua memória»: quanto você lembraria se revisasse agora, o que está esquecendo e o acerto por tipo de cartão.",
    ],
  },
  {
    v: "0.9.8",
    data: "novembro/2026",
    titulo: "Ler e anotar, e notas que se ligam",
    itens: [
      "«Ler e anotar» em cada material (menu ⋯): o texto da página de um lado e as suas anotações do outro. Selecione um trecho para grifar em 3 cores ou comentar. No celular, as duas metades viram abas.",
      "As anotações ficam presas ao trecho, não à posição: se a página for relida (Visão ou arquivo novo), elas acompanham o texto. Se o trecho sumir, a anotação aparece como «a revalidar» para você escolher de novo; nunca é pintada em outro lugar.",
      "A página de cada tópico ganhou «Anotações de leitura»: um clique abre o leitor naquela página.",
      "«Sugerir ligações» em cada resumo: a IA aponta as suas notas que complementam, aprofundam, exemplificam, são exceção ou contradizem aquela. As notas não mudam; você confirma, troca o tipo ou desfaz.",
    ],
  },
  {
    v: "0.9.7",
    data: "novembro/2026",
    titulo: "Nota rápida e cadernos",
    itens: [
      "Nota rápida de qualquer tela: Alt+N (ou «Nota rápida» na busca Ctrl+K, que é o caminho no celular). A 1ª linha vira o título, o Mentor propõe o tópico e a nota vai para a «Caixa de entrada». Ctrl+Enter guarda.",
      "Cadernos em Resumos: crie cadernos e subcadernos do seu jeito e mova cada resumo para onde quiser. Apagar um caderno nunca apaga as notas: elas sobem para o caderno de cima.",
      "A página de cada tópico (Dossiê) mostra agora também as aulas do cursinho que o cobrem e as revisões dele.",
    ],
  },
  {
    v: "0.9.6",
    data: "novembro/2026",
    titulo: "O Mentor passa a conhecer você (e a prestar contas)",
    itens: [
      "Nova seção no Mentor: «O que o Mentor sabe de você». Cada item diz de onde veio: o que você disse, o que os seus dados mostram, o que o Mentor deduziu (só vira fato quando você confirma) e o que vale só por um tempo («viajo esta semana»). Dá para corrigir e apagar qualquer item.",
      "O que vence, ou que os seus dados desmentem («estudo 4 h por dia» quando a média real é 1 h), deixa de ser usado e aparece como desatualizado.",
      "O chat do Mentor agora conhece o seu panorama e o último plano, em vez de só o nome do concurso.",
      "Recomendações anteriores: cada tarefa que o Mentor propôs, se você seguiu ou não, e o que aconteceu no tópico depois, comparado com tópicos de dificuldade parecida. É indício, não prova, e nada é concluído com menos de 10 questões.",
      "Você escolhe quanto o Mentor faz sozinho: Assistido (como antes), Colaborativo (as tarefas entram sozinhas na agenda) ou Autônomo (aplica o que você autorizar). Tudo o que ele aplica fica no histórico, com desfazer.",
      "A análise do progresso e a correção de redação passam a usar um modelo mais forte; o resto continua no econômico. Dá para desligar em Configurações › IA.",
      "Correção: sessões lançadas só com a data contavam como estudo ao meio-dia, e o Mentor dizia que você rende de manhã sem base para isso.",
    ],
  },
  {
    v: "0.9.5",
    data: "novembro/2026",
    titulo: "Código do cofre",
    itens: [
      "Em Configurações › Sincronização, o cofre agora tem um código. Quando todos os seus aparelhos estiverem nesta versão, use «Fechar o endereço antigo»: daí em diante, ninguém encontra o seu cofre só adivinhando a senha. Um aparelho novo entra com a senha e o código.",
      "Ao conectar, o app pergunta antes de criar um cofre novo quando não encontra nenhum (antes, criava em silêncio).",
      "Correção: uma tentativa de conectar com o código errado podia, na sincronização seguinte, criar um cofre novo separado do seu. Não acontece mais.",
      "Os endereços de pré-visualização do site, que ficavam fora do login, não abrem mais o app.",
    ],
  },
  {
    v: "0.9.4",
    data: "novembro/2026",
    titulo: "Cofre mais protegido e sincronização mais segura",
    itens: [
      "O seu cofre na nuvem muda de endereço uma única vez, sozinho: deixa de ficar num endereço calculado a partir da senha e passa para um endereço aleatório. No endereço antigo fica só um ponteiro cifrado, que é como um aparelho novo, sabendo só a senha, encontra o cofre. Nada muda no seu uso.",
      "Aparelho ainda na versão anterior passa a pedir «atualize o Mentor» para sincronizar, em vez de arriscar gravar por cima do cofre.",
      "No computador, a chave da IA e a senha do cofre saem do banco do app e vão para o Gerenciador de Credenciais do Windows.",
      "Correção importante: uma sincronização feita à mão podia rodar junto com a automática e, raramente, fazer sumir algo criado num aparelho. Agora uma espera a outra.",
      "Correção: restaurar da nuvem logo depois de digitar a senha podia deixar o aparelho vazio, por uma gravação que chegava no meio. Não acontece mais.",
    ],
  },
  {
    v: "0.9.3",
    data: "novembro/2026",
    titulo: "Mais leve e mais seguro",
    itens: [
      "Materiais e Edital abrem na hora: com quase 500 materiais, a tela montava cerca de 4 mil botões a cada clique; agora monta só o que está aberto. As disciplinas começam recolhidas: um toque abre a que você quer.",
      "O app grava muito menos a cada clique: as descrições de figuras das apostilas (quase 7 MB) passaram a ficar junto das páginas, e o resto do estudo encolheu de 8,6 MB para 1,8 MB.",
      "Questões de prova anterior: ao colar a prova, banca, ano, órgão, cargo e formato são lidos do cabeçalho. O que você digitar prevalece.",
      "Cada questão, erro, flashcard e resumo guarda quem pôs o tópico (o Mentor sozinho, uma sugestão dele que você escolheu, ou você) e quando. Em Configurações › IA, o cartão «Classificação automática» mostra quantas classificações do Mentor você precisou corrigir.",
      "Segurança na versão web: política de conteúdo em modo de observação (o navegador avisa o que bloquearia; os avisos ficam só no aparelho e entram no relatório de diagnóstico) e links de fontes da IA aceitam só endereços http, https e e-mail.",
    ],
  },
  {
    v: "0.9.2",
    data: "novembro/2026",
    titulo: "Menos cadastro: o Mentor propõe, você confirma",
    itens: [
      "Ao parar o cronômetro, a sessão já vem montada: tempo, tópico, questões que você fez e páginas que abriu. Um toque em «Registrar». O formulário completo continua em «Ajustar», já preenchido.",
      "Nos formulários de material, resumo, erro, flashcard e questão, você não escolhe mais disciplina e tópico numa lista de 401: o Mentor lê o que você escreveu e propõe. Em texto curto, ele mostra 3 opções de um toque em vez de adivinhar. A sua escolha sempre manda.",
      "Hoje ganhou a caixa «Mandar para o Mentor»: cole uma questão, um erro, um trecho, uma tarefa ou uma lei (ou arraste um PDF) e ele abre o lugar certo, já preenchido.",
      "E a fila «A confirmar»: sessão do cronômetro não registrada, questão sem tópico e vínculos suspeitos entre as suas apostilas e o edital, cada um com um toque.",
      "Vínculos suspeitos: conferindo 200 ligações que o app tinha feito sozinho entre seções das apostilas e tópicos do edital, 1 em cada 3 estava errada (títulos genéricos como «Requisitos» caindo em «Petição inicial»). Agora o Mentor aponta as que ele contesta pelo conteúdo, e você troca ou mantém.",
      "«Montar a semana» em um clique: o ritmo e o nível de cada disciplina são estimados do que você já fez; a grade de 29 campos continua em «Corrigir».",
      "No Caderno de Erros, a disciplina deixou de ser obrigatória: o Mentor propõe pela descrição.",
      "Nomes de tópico mais curtos no foco do dia e nas tarefas (o nome inteiro aparece ao passar o mouse).",
      "Gasto com IA: teto padrão de US$ 5 por mês também no aplicativo do computador.",
    ],
  },
  {
    v: "0.9.1",
    data: "novembro/2026",
    titulo: "O Mentor passou a ler de verdade os seus materiais",
    itens: [
      "Importante: O Mentor podia dizer que respondeu \"com base no seu material\" sem ter olhado para ele: quando existia um índice de busca por significado, a busca nas apostilas era descartada, e esse índice cobria só 2 dos seus materiais. Agora as duas buscas se somam, e nenhuma é jogada fora.",
      "A busca nas apostilas passou a ser por PÁGINA: a resposta cita o material e a página, e o botão «abrir pág.» mostra exatamente o trecho de onde veio.",
      "Súmula, artigo, tema, informativo e lei citados na pergunta são procurados ao pé da letra: «Súmula 385» traz as páginas que citam a súmula, não as que só têm o número 385 solto. Expressão entre aspas também é procurada exatamente.",
      "A busca ficou muito mais certeira e rápida: nos testes com as suas apostilas, achar o material certo entre os 5 primeiros subiu de 10–35% para 90–100%, e cada busca leva milésimos de segundo.",
      "O rodapé da resposta diz de onde veio o apoio (seu material, suas questões e flashcards, ou o guia do app) e, com o Gemini, o que foi enviado ao Google.",
      "Gasto com IA: Configurações › IA mostra quantas chamadas, tokens e quanto (estimado) você gastou hoje e no mês, e deixa definir um teto. Atingido o teto, nada mais é enviado até o dia virar.",
      "Flashcards e questões gerados de um trecho guardam o material e a página de onde vieram.",
    ],
  },
  {
    v: "0.9.0",
    data: "novembro/2026",
    titulo: "Um aparelho não apaga mais o que o outro fez",
    itens: [
      "Importante: SINCRONIZAÇÃO. Até aqui, quando dois aparelhos mudavam coisas diferentes, o que sincronizava por último apagava o trabalho do outro sem avisar. Agora o que cada aparelho faz se JUNTA, item por item: uma questão criada no computador e uma sessão registrada no celular ficam as duas.",
      "Quando os dois aparelhos mudam a MESMA coisa (o mesmo resumo, por exemplo), nada se perde: a versão em uso fica no lugar, a outra fica guardada, e Configurações › Sincronização mostra as duas para você escolher.",
      "Cópias de segurança da sincronização: quando há conflito, o app guarda os dois lados por 30 dias, e você pode restaurar. Restaurar JUNTA a cópia aos dados de hoje, sem apagar nada.",
      "Item apagado num aparelho continua apagado nos outros, inclusive num aparelho reinstalado.",
      "Importante: atualize o Mentor em todos os seus aparelhos. Uma versão antiga não consegue mais gravar no cofre depois que uma versão nova gravou (ela recebe um aviso de erro e não perde nada do que tem; só precisa ser atualizada).",
      "O endereço personalizado do cofre (opção avançada) agora vale já na primeira conexão.",
    ],
  },
  {
    v: "0.8.28",
    data: "setembro/2026",
    titulo: "Seus segredos pararam de circular, e o app na web virou produto de verdade",
    itens: [
      "Importante: SEGURANÇA. A chave da sua IA viajava dentro do endereço das chamadas (e endereço fica em histórico, em log de rede e em mensagem de erro) e ficava escrita no HTML da própria página, legível por qualquer extensão do navegador. Agora vai num cabeçalho, e o campo de configuração nasce vazio: deixe em branco para manter a chave salva, ou use «remover a chave salva».",
      "Importante: A senha do cofre exigia só 6 caracteres, sendo ela o endereço E a chave dos seus dados na nuvem: não há conta, e-mail de recuperação nem segundo fator. Cofre novo agora pede 12 caracteres, e há um botão que sugere uma frase de 4 palavras. Quem já tem cofre com senha curta continua entrando normalmente; o app só avisa.",
      "Importante: Dois aparelhos podiam se sobrescrever ao sincronizar. Agora o servidor recusa gravar por cima de uma versão que o seu aparelho não viu, e a próxima sincronização traz o que mudou antes de enviar.",
      "Importante: Duas janelas do app abertas ao mesmo tempo se apagavam mutuamente: cada uma grava o estado inteiro, então a última a salvar vencia. Agora o app funciona numa janela por vez e diz isso, com saída para o caso de a outra ter travado.",
      "Importante: O navegador podia apagar a sua biblioteca inteira para liberar espaço, porque tratava os dados do app como cache. Agora o app pede que sejam preservados, e Configurações mostra quanto você ocupa, quanto cabe, e avisa se ainda estiverem sujeitos a limpeza automática.",
      "O texto dos seus materiais é enviado à IA como CONTEÚDO A ANALISAR, com uma regra explícita de que nada dentro dele é ordem. Uma apostila com instruções escondidas no meio do texto não consegue mais mudar o que a IA faz.",
      "Resumos gerados por IA passaram por uma revisão de segurança: o app agora aceita apenas a formatação que um resumo precisa (títulos, listas, tabelas, negrito, links) e descarta o resto, mantendo o texto.",
      "No aplicativo de computador: o cronômetro flutuante virou uma janelinha de verdade, que fica acima de qualquer programa. Antes ela só ficava acima da própria janela do app, o que não servia para estudar num PDF com o tempo à vista.",
      "No celular: importar PDF agora funciona sem internet (o leitor de PDF passou a ser guardado junto com o app) e o ícone na tela de início deixou de sair borrado.",
      "Abrir vários PDFs numa sessão deixou de acumular memória. Em bibliotecas grandes, isso era o que fazia o app travar ou fechar sozinho no meio de uma importação.",
      "O Mentor no chat aprendeu a abrir cinco telas que ele não conhecia: Simulados, Mapas mentais, Revisões, o Guia e o «Por onde começar».",
    ],
  },
  {
    v: "0.8.27",
    data: "setembro/2026",
    titulo: "Seus dados não se perdem mais em silêncio, e os números do app pararam de mentir",
    itens: [
      "Importante: SEGURANÇA. O «Backup compartilhável» levava a chave da sua IA e a SENHA DO SEU COFRE dentro do arquivo, num botão que dizia «seguro para compartilhar». A senha do cofre é a identidade dele: quem recebesse o arquivo poderia ler e SOBRESCREVER o seu estudo em qualquer aparelho. Agora as duas coisas saem do arquivo, e a tela diz o que cada backup leva de verdade.",
      "Importante: Questão colada sem gabarito virava a alternativa «A». Você estudava, «errava» e memorizava uma resposta que o app tinha inventado, e o erro ainda entrava no Caderno como se fosse seu. Agora a questão sem gabarito é marcada em vermelho e o «Adicionar» recusa até você apontar a correta.",
      "Importante: Quando o app não conseguia SALVAR (espaço acabando, por exemplo), nada aparecia na tela: você estudava a noite inteira e o dia não tinha sido gravado. Agora surge um aviso que fica, com «tentar salvar de novo».",
      "Importante: Quando o app não conseguia LER os seus dados na abertura, ele se comportava como aparelho novo e o primeiro clique apagava tudo por cima. Agora ele para, avisa que os dados NÃO foram apagados e não grava nada até você escolher o que fazer.",
      "Material cujo conteúdo não abriu numa sessão passou a dizer isso, em vez de parecer vazio. Isso importa porque «Atualizar material» relê o arquivo e apagaria o que a Visão transcreveu das páginas escaneadas: agora ele pede confirmação nesse caso.",
      "O dia passou a ser o SEU, não o de Greenwich. Depois das 21h, o contador de hoje zerava, o calendário pintava o quadrado errado e a sua sequência de dias «quebrava» com você estudando.",
      "Um erro antigo empurrava Revisão para sempre: acertar a mesma questão depois não mudava nada, e tirar o erro do Caderno também não. Agora conta a ÚLTIMA resposta daquela questão.",
      "As questões feitas no app eram contadas duas vezes no Acompanhamento, por um botão que o próprio app oferecia («usar no registro»). O botão saiu; o campo de questões do registro agora diz claramente que é para as feitas FORA do app.",
      "«Cobertura do edital» mostrava três números diferentes em três telas. Agora é um só, e ele conta os tópicos concluídos.",
      "DESFAZER: errou o toque no flashcard e mandou o cartão para daqui a 30 dias? «desfazer a última nota» (ou a tecla Z) devolve o agendamento. Na lista de questões, «Não era essa» apaga a resposta, diferente de «Refazer», que acrescenta uma tentativa nova.",
      "O simulado sobrevive ao F5: antes, recarregar a página no meio da prova apagava respostas, embaralho e tempo. Ele volta pausado, com tudo. E sair da tela agora pausa a prova, em vez de deixar o relógio correndo.",
      "Feriado no Planejamento passou a existir: o campo estava lá e não era lido por nada, então o plano marcava tarefa no feriado. A semana sem dia útil também deixou de dizer que o problema era falta de tópico.",
      "Ao importar vários arquivos de uma vez, o aviso de «sem disciplina» era silenciado se UM nome entre dezenas parecesse uma matéria. E «refinar com IA» mandava o edital inteiro, desfazendo a matéria que o import tinha acertado: era daí que vinha aula de português vinculada a Direito Constitucional.",
      "Trocar, criar ou remover concurso no meio de uma geração da IA agora é recusado com aviso: o lote cairia no concurso errado. O cronômetro passou a saber de qual concurso é o tempo, e o registro avisa quando ele veio de outro.",
      "Apagar um concurso passou a apagar também os PDFs, as páginas e o índice dele, que antes ficavam ocupando espaço no banco para sempre.",
      "Nota: o agendamento dos flashcards continua sendo a escada 24h · 7 · 15 · 30 dias, como sempre foi. O que mudou foi o comentário no código, que se descrevia como «SM-2» sem ser.",
    ],
  },
  {
    v: "0.8.26",
    data: "agosto/2026",
    titulo: "Correção: cada material subia duas vezes na sincronização",
    itens: [
      "CORREÇÃO: na sincronização, o conteúdo de cada material era enviado DUAS vezes. A lista de materiais do app é a mesma do concurso ativo, e a varredura contava as duas, então uma biblioteca de 495 materiais virava 990 envios. Não havia risco de perda (o segundo envio sobrescrevia o primeiro, idêntico), mas gastava o dobro de tempo e de dados: visível no contador «Enviando materiais… X de N».",
    ],
  },
  {
    v: "0.8.25",
    data: "agosto/2026",
    titulo: "O conteúdo do material desce quando você precisa dele, e a IA nunca gera sem ele",
    itens: [
      "Fecha o que a 0.8.24 abriu: com o texto dos materiais fora do pacote de sincronização, faltava garantir que TUDO que gera a partir de material buscasse o conteúdo antes. Agora buscam: questões (múltipla escolha e Certo/Errado), flashcards, mapa mental, tema de escrita, extração de lei seca e jurisprudência, resumo, sumário, detecção de tópicos e relevância: pela tela, pelo chat ou por atalho.",
      "REGRA NOVA E IMPORTANTE: se o conteúdo não puder ser baixado (sem internet, ou sincronização desligada naquele aparelho), a geração PARA e avisa, em vez de gerar assim mesmo. Sem o texto do material, a IA produziria do próprio repertório e o resultado apareceria como se tivesse saído do seu material. Gerar sem fonte continua existindo, a pedido, e vem marcado com «Sem fonte · confira».",
      "Gerar a partir de um TÓPICO agora baixa os materiais que cobrem aquele tópico antes de montar o contexto, e recusa se eles existirem mas não descerem, em vez de cair silenciosamente no modo sem fonte.",
      "Enquanto o material desce, aparece «Baixando «Aula 07 - Atos Administrativos»…» em qualquer caminho, para a espera não parecer travamento.",
      "Em Materiais: o material que ainda está no cofre mostra «baixar conteúdo» no cartão (com as páginas e figuras que ele tem, pela ficha), e a busca avisa quantos materiais estão sem o texto aqui: com botões para baixar a disciplina que você está estudando ou tudo, com o tamanho à vista. A busca por palavra passou a olhar também o SUMÁRIO, que está sempre disponível.",
      "Na revisão de tópicos, o tópico cujo material está no cofre deixa de dizer «não tem resumo para reler»: mostra o material e oferece baixá-lo, sem bloquear a avaliação de memória.",
      "PROTEÇÃO: «Backup completo» feito num aparelho que ainda não baixou os materiais avisa que sairia sem esse conteúdo (importá-lo em outro aparelho substituiria a biblioteca pela versão vazia), e a importação de backup passou a alertar quando o arquivo tem muito menos conteúdo que o app.",
      "Desconectar a sincronização agora avisa quantos materiais ficariam inacessíveis naquele aparelho.",
      "A primeira sincronização (que envia o conteúdo de todos os materiais) mostra «Enviando materiais… X de N», envia quatro por vez e não desiste de tudo se um falhar: o que faltar vai na próxima.",
      "Material apagado também apaga o pacote dele na nuvem; se estiver sem internet na hora, fica anotado e é apagado na sincronização seguinte.",
    ],
  },
  {
    v: "0.8.24",
    data: "agosto/2026",
    titulo: "A sincronização deixa de mandar a biblioteca inteira a cada vez: o celular volta a dar conta",
    itens: [
      "MUDANÇA IMPORTANTE. O que sobe para o cofre passou a ser o ESQUELETO da biblioteca (títulos, disciplinas, sumários, vínculos, e todo o resto do app), e o texto de cada material virou um pacote próprio, baixado quando você abre aquele material. Medido na biblioteca real: o que subia a cada sincronização caiu de 48,6 MB para 278 KB.",
      "Por que isso importa no iPad e no celular: antes, para abrir UMA aula, o aparelho tinha de baixar, decifrar e processar a biblioteca toda. Com o curso completo do cursinho (49 mil páginas) isso passou do que um navegador de celular aguenta: o app estava virando só-desktop.",
      "A subida também ficou incremental: material que não mudou não sobe de novo. Uma sessão de estudo mexe em revisões e questões, não em apostila.",
      "ATENÇÃO. Os outros aparelhos precisam ser atualizados. Um aparelho em versão anterior vai avisar «este cofre foi gravado por uma versão mais nova do app» e parar de sincronizar até ser atualizado. Ele NÃO perde nada: a recusa existe justamente para não deixar uma versão antiga gravar por cima.",
      "No material que ainda não foi baixado neste aparelho, o cartão mostra «baixar conteúdo», e o conteúdo também desce sozinho quando você usa o material (gerar questões, flashcards, mapa mental, extrair).",
    ],
  },
  {
    v: "0.8.23",
    data: "agosto/2026",
    titulo: "«Ler figuras e tabelas» passa a transcrever o que está dentro da figura, não a resumi-la",
    itens: [
      "CORREÇÃO IMPORTANTE. A leitura de figuras devolvia o ÍNDICE do diagrama, não o conteúdo: \"diagrama detalhando as autoridades competentes para os graus Ultrassecreto, Secreto e Reservado\". Quem classifica cada grau, que é a informação que só existe dentro da imagem, se perdia. Agora a IA transcreve item por item, mantendo cada rótulo junto da sua lista e usando tabela quando a figura é um quadro comparativo. Medido nas mesmas páginas: 944 caracteres de conteúdo antes, 1.569 depois.",
      "CORREÇÃO. Páginas cheias de artigo de lei ficavam pendentes para sempre. O filtro do Gemini corta a resposta quando ela reproduz texto que ele reconhece, e a fila tratava isso como se a imagem tivesse sido recusada: tentava de novo, tomava o mesmo bloqueio e desistia. Agora, ao ser barrada, a IA refaz a página reescrevendo o conteúdo em vez de copiá-lo: preservando nomes, prazos, números e artigos.",
      "CORREÇÃO: a fila de figuras confundia \"acabou a cota do Gemini\" com outros erros em parte dos casos, por um defeito na verificação da mensagem de erro.",
    ],
  },
  {
    v: "0.8.19",
    data: "agosto/2026",
    titulo: "O material passa a ter disciplina, e escolher a aula certa vira uma busca, não uma rolagem",
    itens: [
      "NOVO. Cada material tem DISCIPLINA própria, escolhida na importação (vale para a fila inteira) ou depois, em «Definir disciplina» no menu do material. Antes ela era adivinhada: pelo título, na hora de casar o sumário com o edital, e pelo tópico mais frequente, na hora de agrupar a lista: duas deduções que discordavam entre si.",
      "CORREÇÃO GRAVE. O sumário de um material podia se vincular a tópico de OUTRA matéria. Numa aula de Direito Administrativo, o capítulo \"Fontes, interpretação e integração do Direito Administrativo\" foi parar em \"Fontes do Direito Tributário\". Com a disciplina declarada, o casamento não sai dela: o bloco fica sem vínculo em vez de cair na matéria errada.",
      "NOVO. Escolher material agora é um campo com BUSCA, agrupado por disciplina: digite \"atos administrativos\", \"aula 07\" ou o nome do curso e a lista filtra. Vale nos cinco lugares em que se escolhe material (Gerar com IA, adicionar/extrair questões, flashcards, correção de redação e importar lei seca/jurisprudência). Antes era uma lista corrida na ordem de importação: com uma aula por PDF, achar a certa era rolar centenas de linhas, e lotes importados em datas diferentes deixavam a mesma matéria espalhada.",
      "CORREÇÃO. Em Mapas Mentais, a lista de materiais era cortada nos 80 primeiros, sem avisar: o resto simplesmente não aparecia. Agora vem inteira, agrupada e com busca.",
      "Curso que não é disciplina do seu edital (\"Legislação Penal Especial\", \"Direitos Difusos e Coletivos\") entra pelo nome dele e ganha grupo próprio, como já acontecia no Plano do cursinho. Material geral (edital, guia do cursinho, resumo de véspera) fica em \"Avulsos\", no fim da lista e dos seletores.",
      "Dentro do grupo da disciplina, o material aparece sem repetir o nome dela: \"Direito Administrativo - Aula 07 - Atos\" vira \"Aula 07 - Atos\". Onde o material aparece fora dessa lista (fonte de uma questão ou flashcard, dossiê, busca por significado, chat), o nome da disciplina vai junto: antes \"Aula 01\" não dizia de que matéria era.",
      "NOVO: «Renomear» material, no menu. Até agora só dava para renomear trocando o arquivo.",
      "CORREÇÃO: marcar um subtópico em \"Gerar com IA\" recarregava a janela e jogava a rolagem de volta ao topo, a cada clique.",
      "CORREÇÃO: o seletor de material vazava para fora da linha, por cima dos botões, quando o nome era longo.",
      "NOVO: cada material mostra a DATA em que entrou (\"importado em 19/08/2026\"), e a data muda quando você traz o arquivo novo: é o que responde \"esta apostila ainda é a versão do cursinho?\" meses depois. O tooltip guarda a data da primeira importação.",
      "Na lista, o material fica em ordem natural pelo nome dentro da disciplina: a \"Aula 02\" importada semanas depois entra na posição 2, não no fim.",
      "Os seletores de material perderam a opção \"nenhum\": extrair de um material ou gerar a partir dele exige um material. A opção só dava para escolher o que não funciona.",
      "NOVO. «Recolher» em Materiais: fecha todas as disciplinas de uma vez (e cada uma abre/fecha sozinha, com a escolha lembrada). Com uma aula por PDF, uma disciplina ocupa dezenas de cartões e chegar à seguinte era rolagem pura.",
      "O filtro por tópicos saiu da tela de Materiais: ele olhava só o tópico principal do material, então uma aula que cobre 30 tópicos só aparecia filtrando por um deles. Quem responde \"quais materiais cobrem este tópico\" é o Dossiê do tópico, que já lista os materiais COM as páginas. O «Agrupar por» perdeu a opção Tópico pelo mesmo motivo.",
      "CORREÇÃO. A busca em Materiais não mostrava nada quando as disciplinas estavam recolhidas: o resultado ficava dentro do bloco fechado. Agora buscar abre os blocos.",
      "CORREÇÃO: na lista de escolha, os nomes saíam centralizados em vez de alinhados à esquerda, e ficavam cortados quando o título era longo.",
    ],
  },
  {
    v: "0.8.18",
    data: "agosto/2026",
    titulo: "O foco de hoje aceita qualquer tarefa do plano, com ou sem tópico",
    itens: [
      "CORREÇÃO. O foco só conseguia ser um TÓPICO, então tarefa como \"ler lei seca\" ou \"ver informativo\" nunca virava foco. E toda tarefa vinda de importação de cronograma nasce sem tópico (o formulário de importação não tem esse campo), o que deixava boa parte do plano de fora. Agora o foco é a TAREFA: o card mostra o título dela, e o tópico é opcional.",
      "Clicar em qualquer tarefa pendente (do plano ou avulsa, com ou sem tópico, com ou sem tempo) coloca ela em foco. Antes só funcionava se a tarefa tivesse tópico ou tempo estimado, e a avulsa sem tópico só abria o cronômetro sem mudar o foco.",
      "A categoria da tarefa passa a definir a fase TODA vez que o foco muda (Prática→Prática, Revisão→Revisão, Materiais/Lei Seca/Jurisprudência→Estudo). Antes isso valia só na primeira abertura do app e nunca mais.",
      "O foco expira sozinho: ao virar o dia, ou quando a tarefa em foco é concluída ou apagada, ele volta a seguir o plano. Antes uma escolha antiga grudava até você recarregar o app.",
      "O cronômetro flutuante mostra o título da tarefa quando ela não tem tópico: antes exibia só a fase (\"Estudo\") e não dava para saber o que estava rodando.",
      "O card do Mentor agora tem botões: \"Estudar <tópico>\" e \"Revisar (N pendentes)\" trocam o foco em um clique, do mesmo jeito que clicar numa tarefa. Antes a sugestão era só texto.",
      "No Plano do cursinho: o nome da aula e o contador de tópicos ficam na mesma linha, os títulos do \"Ver por tópico\" deixaram de sair desalinhados, e a barra ganhou dois controles separados: um recolhe as disciplinas, outro os vínculos de cada linha.",
    ],
  },
  {
    v: "0.8.17",
    data: "agosto/2026",
    titulo: "O foco de hoje passa a seguir o SEU plano do dia",
    itens: [
      "CORREÇÃO. O card \"Seu foco agora\" ignorava o que você tinha planejado para hoje: ele vinha sempre do ciclo (revisão vencida, tópico menos estudado, ordem das aulas). A tela dizia uma coisa no \"Plano de hoje\" e outra no card de foco, e o cronômetro e o \"Registrar sessão\" herdavam a segunda. Agora, havendo plano para hoje, o foco é a primeira tarefa pendente dele, na ordem em que você planejou. Sem plano, continua como antes.",
      "O bloco de tempo da tarefa também entra: o cronômetro já nasce com os minutos que você estimou, e o \"Registrar sessão\" abre com o tópico, a fase e a tarefa pré-selecionados: tudo continua editável, é sugestão, não trava.",
      "A fase segue a categoria da tarefa: Prática vira Prática, Revisão vira Revisão, e Materiais/Lei Seca/Jurisprudência viram Estudo.",
      "Tarefa AVULSA (sem dia marcado) não vira foco sozinha: só quando você clica nela, como já era. E o selo do card agora diz \"do seu plano de hoje\" quando o foco veio do plano, em vez de creditar a escolha ao Mentor.",
    ],
  },
  {
    v: "0.8.16",
    data: "agosto/2026",
    titulo: "As aulas de cursos como \"Difusos e Coletivos\" voltaram a aparecer, e as duas visões do plano viraram a mesma tela",
    itens: [
      "CORREÇÃO. Aulas de cursos que não são disciplina do seu edital (\"Direitos Difusos e Coletivos\", \"Legislação Penal Especial\") eram dissolvidas dentro de alguma disciplina do edital: apareciam vinculadas no \"Ver por tópico\", mas não havia como achá-las no \"Ver por aula\". Agora cada curso desses tem o seu próprio bloco, com o nome que o cursinho usa.",
      "O nome da aula não repete mais a disciplina do cabeçalho logo acima: dentro de Direito Constitucional, \"Direito Constitucional - Aula 01 - Considerações Iniciais\" vira \"Aula 01 - Considerações Iniciais\". O nome guardado continua completo.",
      "\"Ver por aula\" e \"Ver por tópico\" pareciam telas de apps diferentes: ordem das disciplinas diferente e vínculos desenhados de outro jeito. Agora as duas seguem a mesma ordem e a mesma anatomia: título em cima, vínculos num bloco que abre sob demanda.",
      "Os tópicos fora de qualquer aula viraram um bloco recolhido com a contagem, em vez de um parágrafo com 200 nomes. E o texto deixa claro o que já era verdade: nem todo tópico do edital precisa de aula do cursinho.",
    ],
  },
  {
    v: "0.8.15",
    data: "agosto/2026",
    titulo: "Plano do cursinho enxuto, e os cursos que não são disciplina do edital deixam de ficar sem conferência",
    itens: [
      "MENOS POLUIÇÃO. Cada aula volta a ser uma linha: o nome completo, o progresso e um contador (\"3 tópicos do edital\"). Os chips dos tópicos abrem sob demanda, como já acontecia no cartão do material. Com 61 aulas numa disciplina, a diferença é a tela caber.",
      "NOVO. \"Mapear cursos fora do edital\", no menu Mais do plano. Cursos do cursinho que não existem como disciplina no seu edital (\"Legislação Penal Especial\", \"Direitos Difusos e Coletivos\") não tinham régua nenhuma: os vínculos deles nunca eram conferidos, e era daí que sobrava vínculo cruzado mesmo depois de revisar. Agora dá para ligar cada um à disciplina correspondente: com a distribuição real dos vínculos à vista para a escolha não ser palpite, ou marcá-lo como transversal, que é resposta legítima para um curso que cobre várias matérias de verdade.",
      "O editor de tópicos do MATERIAL também recolheu: as disciplinas viraram blocos fechados, abrindo sozinha só a que já tem tópico marcado. Antes ele listava os 400 tópicos do edital de uma vez.",
    ],
  },
  {
    v: "0.8.14",
    data: "agosto/2026",
    titulo: "O nome da aula passa a valer como disciplina, e aí os vínculos errados aparecem",
    itens: [
      "CORREÇÃO. Quando a grade nomeia a aula com a matéria na frente (\"Direito Tributário - Aula 01\"), esse prefixo agora define a disciplina da aula. Antes o app usava a disciplina gravada na importação, que nas versões antigas era copiada do PRIMEIRO tópico casado: se o casamento tinha errado de disciplina, a aula inteira ia junto para a disciplina errada, e o \"Revisar vínculos\" da 0.8.13 não via problema nenhum: a régua saía do próprio erro que ela deveria conferir.",
      "Efeito prático: as aulas voltam para a disciplina que o nome delas diz, e os vínculos que apontam para tópicos de outra matéria passam a ser listados pelo \"Revisar vínculos\" (menu Mais do Plano do cursinho), com a lista completa antes de mexer e com desfazer.",
      "A correção de vínculos nunca usa como referência uma disciplina deduzida dos próprios vínculos: seria circular, e todo erro pareceria coerente consigo mesmo. Onde não há prova independente da disciplina, ela não mexe.",
    ],
  },
  {
    v: "0.8.13",
    data: "agosto/2026",
    titulo: "Plano do cursinho: cada aula fica na sua disciplina, e o vínculo não atravessa mais o edital",
    itens: [
      "CORREÇÃO GRAVE. Os assuntos de uma aula eram casados com o edital INTEIRO. Uma aula de Direito Penal com o assunto \"Prescrição\" podia se vincular ao tópico \"Prescrição\" de Civil ou de Administrativo, o que joga a aula (e o progresso dela) na disciplina errada. Agora a disciplina da aula limita o casamento: aula de Penal só casa com tópico de Penal.",
      "O plano passa a se organizar pela disciplina do CURSINHO, não pela vinculação ao edital. A \"Aula 00\", que é introdutória e não casa com tópico nenhum, ficava jogada em \"Sem disciplina\": agora fica no bloco a que pertence, de 00 até o fim.",
      "\"Compatibilizar com IA\" agora faz uma chamada por disciplina, levando só os tópicos dela: a IA não tem como sugerir um tópico de outra matéria. E o sinônimo só é gravado no tópico quando o casamento é de fato aplicado (antes, um palpite recusado já contaminava as importações seguintes).",
      "Na revisão da importação, a disciplina é ESCOLHIDA na lista do seu edital, com a opção \"Outra (fora do meu edital)\": digitar \"Const.\" onde o edital diz \"Direito Constitucional\" não casava nada, e o erro só aparecia depois. Plano com várias disciplinas mostra um seletor por aula.",
      "Um mesmo texto pode trazer VÁRIAS disciplinas: basta separar em blocos começando pelo nome da matéria (\"DIREITO PENAL\" ou \"Disciplina: Direito Penal\"). Cada bloco pode ter a sua \"Aula 00\" sem conflito. Antes elas se atropelavam na hora de atualizar a grade. A ajuda \"Como o app monta o mapa\" foi reescrita conforme o que o app realmente aceita.",
      "NOVO. \"Revisar vínculos\", no menu Mais do plano: encontra os vínculos herdados das importações antigas que apontam para outra disciplina, mostra a lista antes de mexer, corrige e permite DESFAZER. O que já está na disciplina certa não é tocado, inclusive o que você ligou à mão.",
      "NOVO: \"Definir disciplina\" no menu de cada aula, e botão de recolher/expandir tudo no Plano do cursinho e no Dossiê por tópico.",
      "As aulas agora se ordenam pelo NÚMERO dentro da disciplina, e o arrastar saiu. A ordem guardada é a ordem de estudo do Hoje: arrastar na fronteira de duas disciplinas embaralhava essa ordem sem mudar nada na tela: dava para bagunçar o estudo sem perceber.",
      "\"Base de estudo\" mudou-se para Configurações › Estudo, que é onde moram os ajustes do app inteiro (ela muda a ordem das sugestões do Hoje). No plano ficou o atalho.",
      "No registro de sessão, digitar o nome de uma aula que não existe criava-a sem disciplina e podia grudar na aula homônima de outra matéria. Agora casa pelo nome dentro da disciplina do tópico registrado.",
    ],
  },
  {
    v: "0.8.12",
    data: "agosto/2026",
    titulo: "Licença: a chave de assinatura saiu de dentro do aplicativo",
    itens: [
      "SEGURANÇA. O servidor de licenças assinava com um segredo que precisava estar também dentro do app para ele conferir. Como o aplicativo é instalado em cada máquina e o código é público, esse segredo era público: com ele daria para forjar uma licença eterna para qualquer máquina, e uma licença revogada nunca mais seria alcançada. Agora o servidor assina com chave privada (que só ele tem) e o app apenas verifica com a chave pública: verificar não dá poder de assinar. É o mesmo modelo que o app já usava para conferir as atualizações.",
      "A licença se revalida sozinha na primeira abertura com internet: não é preciso digitar chave nenhuma. Máquinas ainda na versão antiga continuam funcionando durante a transição.",
    ],
  },
  {
    v: "0.8.11",
    data: "agosto/2026",
    titulo: "Escolher tópico ficou usável, e a IA passou a gerar para vários de uma vez",
    itens: [
      "Todo lugar em que se escolhe um tópico (Registrar Sessão, vincular questões, filtro, Hoje, Dossiê, Mapas Mentais) trocou a lista corrida de centenas de opções por uma lista agrupada por disciplina, com busca.",
      "Gerar com IA passou a aceitar VÁRIOS tópicos de uma vez (materiais, flashcards, questões, mapa mental, resumo, revisão): a quantidade pedida é dividida entre os selecionados, garantindo que todos entrem na geração: antes só o primeiro entrava.",
      "Modo Foco: dá para riscar alternativa (tesoura, reversível), a resposta agora é selecionar + confirmar em vez de valer no primeiro clique, e a tela não recarrega mais a cada ação. Atalhos por letra (A–F).",
      "Cronômetro: tela cheia voltou como opção própria; a janelinha flutuante foi desabilitada no celular, onde não funciona.",
      "Plano do cursinho: o app passou a reconhecer o nome da disciplina como cabeçalho de bloco mesmo sem escrever \"Disciplina:\".",
      "Plano de hoje mostra as tarefas avulsas pendentes e as concluídas no dia; mais níveis de dificuldade na geração de questões.",
    ],
  },
  {
    v: "0.8.10",
    data: "agosto/2026",
    titulo: "Olho da senha de sincronização: faltava no campo de Configurações",
    itens: [
      "CORREÇÃO: o campo de senha da sincronização em Configurações > Dados nunca teve o botão de mostrar/ocultar (só o do onboarding tinha). Digitar uma frase longa sem poder conferir é erro na certa. Agora tem o mesmo olho dos outros campos de senha do app.",
    ],
  },
  {
    v: "0.8.9",
    data: "agosto/2026",
    titulo: "A guarda de sincronização agora protege o CONTEÚDO dos materiais, não só a quantidade",
    itens: [
      "CORREÇÃO GRAVE: a guarda anti-perda da sincronização só olhava a QUANTIDADE de itens (documentos, tópicos...). Um aparelho que já tinha ficado com o texto de um material vazio (o bug da v0.8.8) continuava com o MESMO NÚMERO de documentos, então a guarda não via problema e deixava ele sobrescrever o cofre bom com uma cópia sem texto nenhum. Agora a guarda também pesa o texto extraído de dentro dos materiais: se ele encolher demais, pede confirmação em vez de sobrescrever sozinha.",
    ],
  },
  {
    v: "0.8.8",
    data: "agosto/2026",
    titulo: "O texto extraído do material voltava vazio em quem só recebia por sincronização",
    itens: [
      "CORREÇÃO GRAVE: no navegador e no celular (que só recebem material por sincronização, nunca importam o PDF), o texto extraído das páginas e os tópicos do sumário apareciam vazios. A sincronização baixava o conteúdo certo, mas o app o descartava antes de gravá-lo em disco. No computador que importou o PDF nunca deu para notar, porque ele grava o texto pelo caminho normal (extração), não pela sincronização.",
      "Corrigido também um efeito colateral: baixar dados da nuvem fazia o aparelho parecer sempre \"o mais novo\", arriscando reenviar (e sobrescrever) o que outro aparelho tivesse acabado de editar.",
      "Sumário do material: o nome do tópico do edital, quando muito longo, agora encurta com \"…\" e mostra o nome inteiro ao passar o mouse: mesmo tratamento que já existia nos tópicos vinculados do cartão do material.",
    ],
  },
  {
    v: "0.8.7",
    data: "agosto/2026",
    titulo: "O cronômetro flutuante não liga mais sozinho, e desiste com elegância onde não funciona",
    itens: [
      "CORREÇÃO: abrir a janelinha flutuante podia INICIAR o cronômetro sozinho. Era o app confundindo o «tocar» interno do vídeo (que é como a janelinha é feita) com um comando seu.",
      "Onde a janelinha não abre de verdade: o caso do iPad e do iPhone : , o app agora percebe na primeira tentativa, abre «só o cronômetro» no lugar e não volta a oferecer a janelinha naquele aparelho. Antes o botão aceitava o clique e não acontecia nada.",
    ],
  },
  {
    v: "0.8.6",
    data: "agosto/2026",
    titulo: "A barra do iPad não invade mais o app, e o cronômetro flutuante ficou nítido",
    itens: [
      "CORREÇÃO no iPad/iPhone: a hora, a data e a bateria do sistema apareciam POR CIMA da barra do app, uma escrita sobre a outra. O app desenha sob a barra do sistema de propósito (para usar a tela toda), mas só reservava espaço embaixo; agora reserva no topo também.",
      "Campo de senha ganhou o botão de MOSTRAR/OCULTAR. Digitar uma frase longa sem poder conferir era erro na certa.",
      "O cronômetro flutuante ficou NÍTIDO: a janelinha era desenhada em resolução baixa e esticada, o que deixava o relógio embaçado.",
      "No iPad e no iPhone o botão de flutuar não aparece mais. Ele não podia funcionar ali (o navegador do iOS não deixa transformar o desenho do relógio em vídeo, e é assim que a janelinha é feita; vale para Chrome e Edge também, que no iOS usam o mesmo motor do Safari). No lugar dele há «abrir só o cronômetro»: adicione essa página à Tela de Início e use-a numa janela pequena ao lado do outro aplicativo.",
      "Primeira tela: saiu o rodapé «funciona sem internet e sem cadastro · a IA é opcional».",
    ],
  },
  {
    v: "0.8.5",
    data: "agosto/2026",
    titulo: "A nota da tarefa sai do tooltip, e o PDF baixa com o nome do material",
    itens: [
      "A NOTA de uma tarefa aparecia na mesma linha do título, cortada, e o texto completo só ao passar o mouse. Agora ocupa a linha de baixo, mostrando as duas primeiras linhas, com «mais» quando há mais que isso, e o link virou clicável, o que importa nas tarefas importadas da trilha (cada uma traz a orientação do professor e o endereço da aula).",
      "O leitor de PDF ganhou um «Baixar» na barra do app, que abre a caixa de salvar do sistema já com o NOME DO MATERIAL. O «salvar» do leitor do navegador propõe um nome interno (um código), e não há como mudar isso de fora.",
      "Trilha: a instrução de uma tarefa podia terminar no meio de um parêntese («… tópicos 2.7 a 2.20. (PDF»), porque no PDF ela é uma linha que não caberia. Agora emenda a continuação.",
    ],
  },
  {
    v: "0.8.4",
    data: "agosto/2026",
    titulo: "A trilha do cursinho vira tarefas, e o PDF passa a ser lido no seu computador",
    itens: [
      "NOVO. Importe o PDF da TRILHA semanal do cursinho em Planejamento ▸ Tarefas avulsas ▸ «Adicionar tarefas» ▸ «Importar de arquivo»: o app recorta as metas numeradas («TAREFA 01», «TAREFA 02»…) na ordem do arquivo, cada uma com o link e a observação do cursinho. A tabela de sugestão de cronograma é ignorada de propósito: as tarefas entram sem dia, e você distribui como quiser. Antes o mesmo arquivo virava 8 tarefas inventadas a partir das primeiras páginas.",
      "PDF com texto agora é lido NO SEU COMPUTADOR, e a IA só entra quando o arquivo é escaneado. A ordem era a inversa: todo PDF subia inteiro para a IA antes de qualquer tentativa : , o que gastava cota, demorava, quebrava quando a rede oscilava e ainda deixava o modelo reescrever o que estava escrito.",
      "Arquivo que está «só na nuvem» (OneDrive/Drive) não podia ser lido e a mensagem só dizia «não consegui ler». Agora o app explica: abra o arquivo uma vez para baixá-lo, ou marque «Manter sempre neste dispositivo».",
      "NOVO. «Refazer sumário», nas opções (···) do material: monta o sumário de novo a partir do texto que já está no app. Diferente de «Atualizar material», ele NÃO relê o arquivo, então não perde o que a Visão transcreveu das páginas escaneadas.",
    ],
  },
  {
    v: "0.8.3",
    data: "agosto/2026",
    titulo: "A biblioteca inteira de uma vez, o PDF no leitor de verdade e os temas que mais caem",
    itens: [
      "O PDF agora abre no leitor do PRÓPRIO navegador: seleção de texto, busca, zoom com Ctrl+roda, página inteira, girar, miniaturas, imprimir e salvar: tudo o que você já conhece, sem uma imitação pela metade. O app entra só com o título, a tela cheia (F11) e o fechar, e abre direto na página do tópico que você clicou.",
      "NOVO. «temas que mais caem» a partir de um material seu. Se você tem um raio-x da banca (aquele PDF com o percentual de cada tema por disciplina), o Edital lê os números e propõe o nível de relevância de cada tópico. Não usa IA nem internet: os números já estão no material. A lista mostra DE ONDE veio cada sugestão e também o que NÃO achou par no seu edital: porque um tema grande às vezes está repartido em vários itens e precisa ser marcado à mão.",
      "NOVO: o cronômetro pode FLUTUAR por cima dos outros aplicativos (botão na janelinha do cronômetro), para acompanhar o tempo estudando em outro programa. No computador a janelinha traz play/pausa; zerar e trocar de modo seguem no app.",
      "Escrita: a foto da resposta manuscrita aceita VÁRIAS folhas de uma vez, ou o PDF exportado do tablet. Uma sentença tem várias páginas, e antes era uma foto por vez.",
      "Materiais: os nomes das três visões diziam a mesma coisa e nenhum descrevia o que fazia. «Ver texto extraído» abria o SUMÁRIO; agora é «Ver sumário». Quem mostra o texto lido do arquivo passou a se chamar «Ver texto extraído», e o editor virou «Editar sumário».",
      "CORREÇÃO: sumário de material cujo índice numera com ponto e sem subnível («1. Direito Constitucional …… 4») saía vazio ou errado, e a página anotada no próprio índice se perdia. Corrigido, junto com o caso de material que reenumera «1., 2., 3.» dentro de cada capítulo: o app montava o sumário com os temas de um capítulo qualquer no lugar dos capítulos.",
      "CORREÇÃO. A etiqueta «página escaneada» mentia: páginas que já tinham texto continuavam marcadas como pendentes. Agora só aparece quando a página está mesmo sem texto.",
      "Dá para escolher VÁRIOS arquivos de uma vez em «Adicionar material»: eles entram numa fila e o app importa um a um, mostrando «Importando 3 de 17». Importar a biblioteca de um cursinho deixou de ser uma tarde de cliques.",
      "Ao ler um PDF grande, a etapa «Lendo o PDF» agora conta as páginas («página 340 de 1.289»). Antes eram minutos de tela parada.",
      "Depois de salvar, o botão mostra «Salvando…» e só libera quando o material está mesmo no disco: antes a janela parecia pronta e o clique seguinte se perdia.",
      "CORREÇÃO IMPORTANTE. O sumário do material ia para a página errada. Com a IA conectada, o app deixava a leitura por imagem do índice passar por cima do sumário que ele já tinha lido corretamente do próprio PDF; e, dentro do leitor determinístico, um link da plataforma («?topic=10.5») tinha prioridade sobre o índice e sobre o título no corpo. Medido nas 17 apostilas do cursinho (339 tópicos de material): 260 e 117 acertos, contra 339 agora. Se você importou material antes desta versão, use «Atualizar material» para refazer o sumário.",
      "O app ficou MUITO mais leve com biblioteca grande: o texto das páginas, o índice de busca por significado e os PDFs saíram do arquivo de estado, que era reescrito inteiro a cada clique. Com 17 apostilas (9.105 páginas), cada gravação caiu de 43 MB para menos de 2 MB.",
      "Os PDFs passaram a ser gravados como arquivo, não como texto codificado: a mesma biblioteca ocupa cerca de 25% menos espaço em disco.",
      "Os tópicos do edital que um material cobre agora ficam recolhidos numa linha só («16 tópicos do edital · Direito Administrativo +6»), que abre quando você quiser: o cartão de uma apostila virava um parágrafo de etiquetas.",
      "CORREÇÃO. Os tópicos vinculados estavam errados em quase metade dos casos. O app casava o título do capítulo com o edital INTEIRO, então bastava uma palavra em comum: «Administração Pública», numa apostila de Constitucional, virava «crimes contra a administração pública» (Penal). Agora o casamento acontece primeiro dentro da disciplina do próprio material e, na dúvida, ele não vincula. Vínculo errado contava como edital coberto. Medido na biblioteca real: 64% → 95% de acerto.",
      "«Ler figuras e tabelas»: a IA lê as páginas com imagem e escreve o que elas mostram, para o conteúdo delas entrar na busca e nas gerações. Um clique faz todas as que faltam, em todos os materiais, e dá para parar no meio e retomar de onde parou. Antes isso rodava sozinho na importação (estourando a cota da IA) e, pior, parava em silêncio nas 30 primeiras páginas de cada material.",
      "A etiqueta «página escaneada» do cartão agora é clicável: leva direto ao aviso que processa a página. Antes ela informava o problema e não oferecia saída.",
      "Materiais: o material é agrupado pela disciplina que ele mais cobre (não mais pelo primeiro tópico vinculado), e a etiqueta de tópico do cartão mostra só o começo do item, com o texto completo no tooltip: o cartão de uma apostila virava um parágrafo.",
    ],
  },
  {
    v: "0.8.2",
    data: "agosto/2026",
    titulo: "Atualizar material com um clique, e o edital sem buracos",
    itens: [
      "Novo botão «Atualizar material», nas opções (···) de cada material: traga a versão nova do arquivo e o app substitui o texto e o sumário MANTENDO tudo o que você criou a partir dele: questões, flashcards, mapas, vínculos com o edital e histórico. Antes isso dependia de o nome do arquivo ser idêntico ao anterior; se o cursinho renomeasse, o app criava uma cópia solta.",
      "Dá para renomear o material na mesma hora, sem perder os vínculos.",
      "Edital em PDF: uma disciplina inteira podia sumir na importação. Direito Penal e Processual Penal são numerados em algarismo romano (I, II, III, IV) e o app só entendia «1., 2., 3.»: todo o programa de Processual Penal era absorvido pela disciplina anterior. Corrigido.",
      "Ainda no edital: uma citação de lei no começo de uma linha («5.903/2006, …») era lida como «item 5» e desalinhava a disciplina em um item: o Direito do Consumidor começava no item 2. Corrigido.",
      "As alíneas do edital (a, b, c…) e os subitens («1: Parte Geral») agora viram tópicos próprios, acompanháveis um a um. O Direito da Criança saiu de 3 tópicos gigantes para 43.",
      "Materiais: o cartão ficou mais limpo. «Ver texto extraído» foi para dentro das opções (···), junto de «Abrir PDF»; fora ficou só «Gerar com IA». Clicar no título continua abrindo o material.",
      "No primeiro acesso, se você tentar avançar sem informar o concurso, o campo agora fica destacado e recebe o foco: antes só aparecia um aviso no rodapé, longe de onde você estava olhando.",
    ],
  },
  {
    v: "0.8.1",
    data: "agosto/2026",
    titulo: "O app lê a apostila e o edital sozinho",
    itens: [
      "Importar a apostila do cursinho em 'Plano do cursinho' agora traz as aulas direto do SUMÁRIO do PDF, sem IA e sem limite de tamanho: antes o recurso era pulado justamente nas apostilas grandes, que são a maioria. Uma apostila de 1.289 páginas com 47 aulas leva alguns segundos.",
      "A disciplina das aulas vem preenchida a partir do nome do arquivo ('10. Direito Ambiental.pdf'), num campo editável acima da lista que vale para todas as aulas do lote.",
      "Materiais: a estrutura por tópicos passou a ser encontrada mesmo quando a página do índice não escreve a palavra 'Índice' (acontecia em um terço das apostilas), e os tópicos aparecem na ordem do documento.",
      "Edital em PDF: o app fica só com o CONTEÚDO PROGRAMÁTICO e ignora vagas, inscrição, recursos e cronograma. O cabeçalho repetido em toda página não vira mais disciplina, e o nome da disciplina impresso de lado na margem passa a ficar no lugar certo.",
      "Quando a apostila é escaneada (sem texto), a IA é chamada só com a IMAGEM da página do índice, em vez do PDF inteiro.",
    ],
  },
  {
    v: "0.8.0",
    data: "agosto/2026",
    titulo: "Espaço: a biblioteca de materiais agora cabe",
    itens: [
      "O PDF original deixou de ficar dentro dos dados do app: fica guardado à parte e é carregado só quando você abre o material. Uma biblioteca que ocupava 489 MB passou a ocupar 36 MB, e salvar ficou quase 4× mais rápido.",
      "A sincronização passou a mandar os dados comprimidos: o mesmo material ocupa cerca de um terço no cofre da nuvem.",
      "No computador, dá para VINCULAR o arquivo original em vez de guardar uma cópia: o app abre o PDF na pasta onde ele já está.",
      "Restaurar o app não apaga mais a chave da IA nem o tema, e a chave da IA passou a ser de cada aparelho (não viaja mais na sincronização).",
      "O grifo em Materiais foi removido (a tela serve para importar, extrair e gerar); grifar continua na Lei Seca.",
    ],
  },
  {
    v: "0.7.1",
    data: "agosto/2026",
    titulo: "Senha de sincronização mais fácil de resgatar",
    itens: [
      "Esqueceu a senha de sincronização? Num aparelho que já está conectado, Configurações → Dados agora tem o botão VER SENHA: ele mostra a senha guardada ali, para você usar nos outros aparelhos.",
      "Ao conectar, dá para guardar uma DICA da senha. Ela fica só naquele aparelho e reaparece quando você for reconectar, inclusive depois de desconectar, que é quando a senha é apagada.",
      "Um link 'Não sei a minha senha' explica o que fazer sem ela: ver a senha num aparelho conectado, trazer tudo por Backup completo + Importar (que não pede senha) ou começar um cofre novo com o que já está no aparelho.",
      "Quem já usa o Mentor em outro aparelho não passa mais pelo formulário de primeira vez: a tela inicial agora pergunta se é a sua primeira vez ou se você já tem conta, e nesse caso pede só a senha.",
      "O 'Backup extra por arquivo' (Google Drive/OneDrive) foi removido: ficava conectado falhando em silêncio e a sincronização por senha já cobre celular e computadores. Para uma cópia à parte, use Backup completo em Configurações → Dados.",
    ],
  },
  {
    v: "0.7.0",
    data: "agosto/2026",
    titulo: "Vários concursos no mesmo app",
    itens: [
      "Agora dá para estudar para MAIS DE UM concurso no mesmo app. Cada concurso guarda o seu próprio edital, materiais, questões, flashcards, histórico, metas e data da prova: nada se mistura.",
      "Para trocar, clique no nome do concurso no alto da tela (no celular, ele fica no topo do menu lateral). Ali também estão 'Novo concurso', 'Renomear' e 'Remover'.",
      "O que é seu e não do concurso continua valendo em todos: tema, chave da IA, notificações, pomodoro, dias de folga, lembretes e as bancas cadastradas.",
      "Criar um concurso novo não mexe no que você já tem: ele nasce vazio e o atual fica intacto. Se criar por engano, dá para voltar ou descartar na mesma tela.",
      "A sincronização continua com UMA senha só: o aparelho onde você digitá-la recebe todos os seus concursos de uma vez.",
      "Seus dados atuais viram automaticamente o seu primeiro concurso, sem que você precise fazer nada.",
    ],
  },
  {
    v: "0.6.4",
    data: "julho/2026",
    titulo: "Estude no celular + sincronização por senha",
    itens: [
      "Agora dá para usar o Mentor no CELULAR: abra o app pelo navegador e use 'Adicionar à tela inicial'. Ele vira um ícone e abre em tela cheia, como um aplicativo.",
      "Sincronização por senha entre o celular e os computadores: você escolhe uma senha, digita uma vez em cada aparelho e pronto. O que estuda num aparelho aparece no outro. Tudo é cifrado (só você lê); os PDFs originais ficam em cada aparelho.",
      "Três formas de usar, os mesmos dados: aplicativo de computador (com os recursos nativos, como buscar a lei no Planalto), navegador no computador e navegador no celular.",
      "Lei Seca. Marcação rápida de volta: favoritar, marcar como difícil e 'o que mais cai' direto no artigo, num clique no ícone, sem abrir o menu.",
      "Lei Seca. Modo foco: botão 'Marcar lido' que marca o artigo e já avança para o próximo (igual à seta).",
      "Gerar com IA ficou mais direto: uma única janela a partir do material importado (ou de um subtópico dele). Mapas mentais agora também perguntam a quantidade, como as demais telas.",
    ],
  },
];

// A "versão de novidades" é a mais recente do changelog.
function ultimaVersao() {
  return NOVIDADES.length ? NOVIDADES[0].v : APP_VERSION;
}

// Há novidade não vista? (config.novidadesVistas guarda a última versão vista)
export function temNovidade(store) {
  const vista = store.get().config.novidadesVistas || "";
  return vista !== ultimaVersao();
}

export function marcarNovidadesVistas(store) {
  store.setConfig({ novidadesVistas: ultimaVersao() });
}

// Abre o painel (janela modal única) e marca como visto.
export function abrirNovidades(store) {
  const corpo = NOVIDADES.map(
    (n) => `
      <div class="nov-bloco">
        <div class="nov-cab"><b>${esc(n.titulo)}</b> <span class="chip chip-count" style="cursor:default">v${esc(n.v)}</span> <span class="muted small">${esc(n.data)}</span></div>
        <ul class="nov-lista">${n.itens.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>
      </div>`
  ).join("");
  abrirJanela({
    titulo: "Novidades",
    corpoHTML: `<div class="novidades">${corpo}</div>`,
  });
  marcarNovidadesVistas(store);
}
