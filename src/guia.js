// Conteúdo do GUIA do sistema (manual de uso). Fica separado da tela para ser, ao mesmo
// tempo, renderizado pela tela Ajuda (ajuda.js) e PESQUISÁVEL pelo Assistente/chat
// (store.recuperarTrechos → buscarNoGuia). Módulo só de dados: não importa UI.
// Convenções: títulos SEM emoji/glifo (o ícone Lucide entra na tela); recursos que
// dependem de IA conectada são marcados com "(IA)" no texto.

// Cada seção: { id, grupo (ou null = topo), titulo, html }.
import { tokens } from "./busca.js";

export const GUIA = [
  {
    id: "ciclo",
    grupo: null,
    titulo: "Como o app funciona (o ciclo de aprendizado)",
    html: `
      <p>O app organiza o estudo num ciclo, e a barra lateral segue esse ciclo em grupos: <b>Rotina</b>, <b>Estudar</b>, <b>Praticar</b> e <b>Revisar</b>.</p>
      <ul>
        <li><b>Estudar</b>: Edital, Materiais, Lei Seca, Jurisprudência, Resumos e Mapas mentais.</li>
        <li><b>Praticar</b>: Questões (múltipla escolha e Certo/Errado na mesma tela), Discursiva e Simulados.</li>
        <li><b>Revisar</b>: Revisões (a central), Flashcards e Caderno de Erros.</li>
        <li><b>Rotina</b>: Hoje, Planejamento, Acompanhamento e o <b>Mentor</b>, que analisa seu desempenho e sugere os próximos passos.</li>
      </ul>
      <p>Tudo gira em torno do <b>Edital</b> (disciplinas e tópicos): cada conteúdo pode ser vinculado a um tópico, e o <b>Dossiê</b> reúne tudo de um tópico num lugar só.</p>`,
  },

  { id: "hoje", grupo: "Rotina", titulo: "Hoje", html: `
      <p>Sua tela de partida: reúne o que importa agora.</p>
      <ul>
        <li><b>Revisões de hoje</b>: hub com flashcards vencidos, lei/jurisprudência, tópicos, mapas e resumos a revisar; cada item abre a tela certa.</li>
        <li><b>Registrar sessão</b>: pelo cronômetro ou lançamento manual, num fluxo de <b>4 etapas</b> (Essenciais, Tempo, Materiais, Finalização). A faixa <b>"Detectei hoje no app"</b> preenche com um toque as questões e flashcards que você já fez aqui; na Finalização dá para marcar o tópico como concluído e programar a revisão (escada editável).</li>
        <li><b>Cronômetro</b>: a pílula no canto superior direito, presente em todas as telas (no Modo Foco ela flutua sobre a leitura); com a sessão rodando, mostra o tempo. Abre com os modos Cronômetro, Timer e Pomodoro (durações configuráveis). Para <b>pausar</b> ou <b>zerar</b>, abra a pílula: os botões de iniciar/pausar e de zerar ficam no painel.</li>
        <li><b>Lembretes</b>: recados rápidos (texto e, se quiser, uma data), no card do Hoje e no item <b>Lembretes</b> do menu lateral (ou em <b>Mais</b>, no celular); marque como concluído quando resolver.</li>
        <li>Aviso da prova (dias restantes) e o resumo do dia.</li>
      </ul>` },

  { id: "planejamento", grupo: "Rotina", titulo: "Planejamento (Cronograma da semana)", html: `
      <p>Suas <b>tarefas</b> da semana, em três formas que convivem:</p>
      <ul>
        <li><b>Soltas</b>: lista livre, sem dia.</li>
        <li><b>Rotina semanal</b>: modelos recorrentes (ex.: toda segunda: X).</li>
        <li><b>Datadas</b>: num dia específico (arrastáveis entre os dias); dá para marcar <b>dias de folga</b>.</li>
        <li><b>Montar a semana</b>: sem IA e individual: cada tópico é pesado pela relevância, pelo que falta estudar, pelo seu <b>aproveitamento</b>, <b>erros pendentes</b>, <b>dias sem contato</b>, <b>flashcards vencidos</b> e pela distância da prova; as durações saem do <b>seu ritmo</b> (páginas por minuto e tempo por questão registrados); tópico que já tem tarefa na semana não se repete; e cada tarefa mostra <b>o porquê</b>. Você confere tudo no <b>preview editável</b> e pode refinar com a IA.</li>
        <li><b>Adicionar tarefas</b>: uma janela com <b>Na semana</b> (cronograma por dia: fiel ao texto ou adaptado à sua realidade pela IA) e <b>Avulsas</b> (sem dia). Também <b>exportar</b> (.ics, .csv, .json ou imprimir).</li>
      </ul>` },

  { id: "acompanhamento", grupo: "Rotina", titulo: "Acompanhamento", html: `
      <p>Sua evolução num relance:</p>
      <ul>
        <li><b>Constância</b>: mapa de calor dos seus dias: mais escuro = mais tempo estudado. Dia sem estudo não pune; dia de folga tem marca própria.</li>
        <li><b>Comportamental</b> (IA): o Mentor lê horários e regularidade e aponta quando você rende mais e o que anda esquecido.</li>
        <li><b>Indicadores</b>: cobertura do edital, aproveitamento, tempo na semana e contagem regressiva da prova.</li>
        <li><b>Por disciplina</b>: um card por disciplina (anel de aproveitamento, cobertura, tempo); abra o <b>Painel da disciplina</b>.</li>
        <li><b>Gráficos, metas, calendário</b> e a tabela de <b>sessões</b> (ordenável, com filtros; dá para editar ou apagar).</li>
      </ul>` },

  { id: "mentor", grupo: "Rotina", titulo: "Mentor IA (Análise do progresso)", html: `
      <p>O Mentor lê seu panorama e <b>sugere</b> ações: nunca executa sozinho (você sempre aprova). A conversa (painel ao lado da tela Mentor, ou pela paleta) é o <b>mesmo Mentor</b> (ver "Mentor em conversa").</p>
      <ul>
        <li><b>Pontos de atenção</b> (offline): cobertura baixa, aproveitamento abaixo da meta, flashcards/erros acumulados, revisões vencidas; cada ponto tem um botão que leva à tela certa.</li>
        <li><b>Análise com IA</b>: sugere um <b>mix</b> para aprovar: metas, flashcards, questões, resumos e leituras de lei/jurisprudência.</li>
        <li><b>Análise automática</b>: com a IA conectada, roda sozinha uma vez por dia, quando você entra no app, e explica o resumo da semana no Acompanhamento; desligue em Configurações → IA.</li>
        <li><b>KPIs clicáveis</b> e a indicação de há quanto tempo você não analisa.</li>
      </ul>
      <p>Diferença para o Planejamento: o Cronograma monta tarefas <b>datadas</b>; a Análise lê o progresso e propõe um mix para aprovar.</p>` },

  { id: "edital", grupo: "Estudar", titulo: "Edital", html: `
      <p>A espinha do app: disciplinas e tópicos. Adicione manualmente, cole o texto ou importe de arquivo (PDF/imagem, inclusive escaneado, também arrastando). Com IA a organização é automática; sem IA, a separação é offline. Nos dois casos há <b>preview editável</b> antes de aplicar. Cada tópico tem:</p>
      <ul>
        <li><b>Relevância</b> ("o quanto cai"): faixa com % ou "Mais cai (sem %)"; sincronizada com o Dossiê.</li>
        <li><b>Concluído</b>: o botão de marcar ao lado do tópico indica que você já o estudou (é o que conta para a <b>cobertura</b>).</li>
        <li><b>Semáforo de aproveitamento</b>: bolinha verde/âmbar/vermelha conforme seu desempenho nas questões do tópico.</li>
        <li><b>Selecionar tópicos</b>: modo de reorganização em lote (mover, unificar ou virar nova disciplina).</li>
        <li><b>Checklist da banca</b> (opcional): confere a sua cobertura contra o edital oficial, sem mudar a sua estrutura.</li>
        <li><b>Plano do cursinho</b> (opcional): cole ou importe o PDF das aulas; o app casa cada assunto com os seus tópicos e, com a base de estudo "Cursinho", o Hoje sugere na ordem das aulas.</li>
      </ul>` },

  { id: "materiais", grupo: "Estudar", titulo: "Materiais", html: `
      <p>Sua base de conteúdo: importe <b>PDF, imagem ou texto</b> (também arrastando o arquivo).</p>
      <ul>
        <li>O texto é extraído automaticamente; páginas escaneadas ou com tabela ficam pendentes e podem ser processadas <b>sob demanda</b> pela Visão/OCR (IA), página a página.</li>
        <li><b>Busca no material</b>: palavra exata, offline, conforme você digita.</li>
        <li><b>Busca por significado</b> (IA): acha pelo sentido; é preciso indexar ("separar") os materiais antes.</li>
        <li>Cada material pode ser <b>grifado</b> (selecione o texto) e ter os <b>tópicos detectados</b> pela IA para agendar revisão.</li>
        <li>O <b>⋯</b> do cartão traz o que se usa estudando: <b>Grifos e notas</b>, <b>Perguntar ao Mentor</b>, <b>Questões prontas</b>, <b>Leis e julgados citados</b> e <b>Abrir o PDF</b>. Dois grupos abrem ali mesmo, com um clique no nome: <b>Organizar</b> reúne edital, disciplina e nome; <b>Gerenciar arquivo e sumário</b> reúne atualizar o arquivo, vincular o original, descartar o PDF, o texto extraído, a Visão e o sumário.</li>
        <li><b>Aulas gravadas</b>: a aba ao lado de <b>Materiais</b>. Grave o áudio da aula pelo botão <b>Gravar aula</b> ou importe um arquivo de áudio, transcreva e anote no minuto certo. O áudio fica neste aparelho.</li>
        <li><b>Gerar com IA</b> (botão no topo de Materiais), modo <b>Várias fontes</b>: junte materiais, resumos, notas, aulas transcritas e até arquivos do computador, diga o <b>foco</b> (ex.: “prescrição e decadência”) e gere um <b>resumo</b> (com <b>Salvar em PDF</b>), questões, itens C/E, flashcards ou um mapa. A IA recebe os trechos que mais falam do foco, de todas as fontes marcadas, e o resumo cita de onde veio cada parte. O mesmo modo aparece em <b>Gerar com IA</b> de Resumos, Questões, Flashcards e Mapas.</li>
      </ul>` },

  { id: "gerar", grupo: "Estudar", titulo: "Gerar com IA e adicionar", html: `
      <p>Duas famílias de botões, com o mesmo jeito em todo o app:</p>
      <ul>
        <li><b>Gerar com IA</b> abre sempre o <b>Estúdio de geração</b>: escolha <b>o que</b> (resumo, questões, flashcards ou mapa mental), <b>de onde</b> (um material, com as partes do índice se quiser; <b>várias fontes</b>: materiais, resumos, notas, aulas, lei seca, jurisprudência, arquivos do computador flashcards, caderno de erros ou tudo <b>de um tópico</b>) e, só se quiser, <b>Ajustar</b> quantidade, formato (Múltipla escolha ou Certo/Errado) e nível. A janela lembra a última escolha.</li>
        <li><b>Adicionar / Criar / Importar</b> abre uma janela em <b>abas</b>, uma forma de trazer por vez, por exemplo, em Flashcards: <b>Um cartão</b>, <b>Vários / Anki</b> ou <b>Das minhas questões</b>; em Questões: <b>Colar ou arquivo</b> (inclusive o PDF do Qconcursos), <b>De um material</b> ou <b>Prova oficial</b>. Arquivos entram pela área de arrastar.</li>
        <li>Nos formulários, o Mentor <b>propõe o tópico</b> pelo que você escreve (“Classifiquei em …”); você troca com um toque.</li>
        <li>Da paleta <b>Ctrl+K</b> (no celular, a barra <b>Ir para… ou perguntar</b>), qualquer tela chega ao <b>Gerar com IA</b> e aos atalhos <b>Adicionar …</b>.</li>
      </ul>` },

  { id: "leijuris", grupo: "Estudar", titulo: "Lei Seca · Jurisprudência", html: `
      <p>Telas gêmeas, cada uma com <b>três abas</b>: pense nelas como verbos: <b>Ler</b> (a letra), <b>Treinar</b> (praticar) e <b>Plano de leitura</b> (planejar).</p>
      <ul>
        <li><b>Ler</b>: a lista com o texto dos dispositivos. Para <b>grifar, selecione o trecho</b>: um menu flutuante aparece com as cores, comentar, copiar e perguntar à IA (não há painel de pincéis). A barra do leitor <b>se oculta ao rolar</b>, sobrando tela para o texto. O botão de estrela marca <b>"O que mais cai"</b>, com a incidência em mini-barra no próprio artigo; o chip <b>Só o que mais cai</b> filtra a lista e o menu <b>Incidência</b> marca em lote (sugerir com a IA, importar uma estatística ou limpar). No menu <b>⋯</b> de cada item: ler em foco, abrir na fonte oficial, marcar para revisar, editar, revogar/cancelar e remover.</li>
        <li><b>Treinar</b>: lançador no modo foco: <b>Certo/Errado</b> (na lei, com diff colorido), <b>Completar a letra</b> (lacunas), <b>Revisar o que vence</b> e <b>Refazer meus erros</b>; na jurisprudência, também a <b>Súmula-duelo</b> (número ou tribunal trocado). Escolha o escopo (tudo ou o que mais cai); <b>começa com um toque</b> no padrão e em <b>Opções…</b> você ajusta quantidade e dificuldade: dá ainda para gerar flashcards e questões do escopo.</li>
        <li><b>Plano de leitura</b>: metas cruas de leitura (ex.: "ler art. 1º a 20"), sem transcrever a letra; cada meta vira <b>tarefa no Planejamento</b>, e dá para importar um cronograma inteiro e dividir em etapas.</li>
        <li><b>Referências citadas</b>: em Materiais › ⋯ › <b>Leis e julgados citados</b>, o app acha o que o material cita; você revisa (explícita, incompleta, inferida pela IA, não localizada) e só o que confirmar entra aqui, numa seção à parte, sem o texto da norma ou do julgado e sem contar como artigo ou lido. Cada uma mostra de onde veio (material, página ou trecho) e tem <b>Importar o texto oficial</b>.</li>
        <li><b>Importar (aba Ler)</b>: um só botão: na lei, letra oficial (busca automática no Planalto, ou colar. O app detecta o que está revogado) ou lista/PDF; na jurisprudência, o <b>Informativo do STF ou do STJ</b> e a <b>Jurisprudência em Teses do STJ</b> direto do site oficial (pelo número, ou o mais recente), súmulas/teses coladas ou um PDF. No topo da Jurisprudência, a faixa <b>Informativos</b> avisa quando sai número novo (“Saiu o nº N · Importar”) e tem o botão <b>Verificar</b>. Tudo com preview editável.</li>
        <li><b>Manter atualizado (só lei)</b>: "Conferir atualização" reconsulta a fonte e mostra por diff o que mudou, entrou ou foi revogado; vira selo de novidade filtrável.</li>
        <li><b>Jurisprudência</b>: marque cancelada/superada (sai do estudo, fica riscada), classifique como Súmula Vinculante e registre o ano do entendimento (o app avisa quando é antigo); súmula que cita um artigo aparece ligada a ele.</li>
      </ul>` },

  { id: "resumos", grupo: "Estudar", titulo: "Caderno (resumos e anotações)", html: `
      <p>Seu caderno digital: item <b>Caderno</b> do menu lateral (no celular, em <b>Mais</b>). No topo, escolha a visão <b>Caderno</b> (páginas) ou <b>Lista</b> (cartões com revisão espaçada).</p>
      <ul>
        <li><b>Caderno</b>: à esquerda, os cadernos (por disciplina ou material), as seções (subcadernos) e as páginas; à direita, a página aberta para escrever direto, com <b>salvamento automático</b>. O ícone de nova página ao lado de um caderno cria uma página nele; o <b>⋯</b> cria seção, renomeia ou apaga. A busca acha pelo título e pelo conteúdo.</li>
        <li><b>Editor</b>: títulos, negrito, itálico, sublinhado, tachado, <b>marca-texto</b> e <b>cor do texto</b>, listas, <b>lista de tarefas</b> (clique no quadradinho; Tab cria subtarefa), citação, <b>destaque</b> (com o cursor nele, a barra mostra <b>7 cores</b> para escolher), bloco recolhível, divisória, <b>tabela</b> (com o cursor numa célula, a barra mostra os botões para <b>inserir ou excluir linha e coluna</b>; Tab na última célula cria uma linha), código e link; listas com <b>subníveis</b> pelo Tab (tópicos • ◦ ▪ – ▹ ·, numerada 1 → a → i); no parágrafo, <b>alinhar</b> (inclusive justificar), <b>recuo da primeira linha</b> e recuo do parágrafo (Tab). <b>Desfazer/refazer</b>: Ctrl+Z e Ctrl+Y (ou os botões da barra), valendo para tudo. Digite <b>/</b> para escolher um bloco, ou use os atalhos: <b>#</b> título, <b>*</b> lista, <b>1.</b> numerada, <b>[]</b> tarefa, <b>&gt;</b> citação, <b>---</b> divisória.</li>
        <li><b>Caderno</b> é o conjunto (por disciplina, material ou como quiser); <b>página</b> é o que se escreve e edita dentro dele; <b>resumo</b> é a página que você GEROU, pela IA (<b>Sintetizar</b>) ou sem IA (<b>Organizar</b>: copia todos os trechos marcados, na ordem, com a localização). Todo resumo abre como página editável: complete, reescreva e marque; o botão <b>PDF</b> salva ou imprime.</li>
        <li>Pelo botão <b>Importar arquivo</b>: <b>Do computador</b> traz o conteúdo de um Word (.docx), PDF ou .txt para a página (o PDF pode virar texto ou ir para os Materiais); <b>Dos Materiais</b> põe na página um atalho para um material que já está no app. Clicar no atalho oferece <b>Ler e anotar</b> ou <b>Gerar a partir deste material</b>; o botão <b>Gerar</b> da página já vem com os materiais dos atalhos escolhidos.</li>
        <li>A busca da lateral procura no título e no texto das páginas e também no <b>nome dos cadernos</b>. O <b>Índice da página</b>, no topo, leva aos títulos e quadros.</li>
        <li><b>Grife</b> o texto selecionando o trecho (marcação).</li>
        <li><b>Revisão espaçada</b>: programe a revisão (24h/7/15/30); ao vencer, escolha <b>Reler</b> ou <b>Recordar</b> (esconde o conteúdo até você revelar) e avalie Esqueci/Lembrei/Fácil.</li>
        <li>Os vencidos aparecem no hub "Revisões de hoje" e na tela <b>Revisões</b>.</li>
      </ul>` },

  { id: "mapas", grupo: "Estudar", titulo: "Mapas mentais", html: `
      <p>Mapas por tópico, para enxergar a estrutura do assunto.</p>
      <ul>
        <li><b>Gerar</b> com IA a partir dos seus conteúdos, colar um outline (offline) ou importar de arquivo.</li>
        <li>Guardados como <b>árvore</b> (ramos que expandem/recolhem); dá para imprimir e gerar flashcards/questões do mapa.</li>
        <li><b>Revisão espaçada</b> própria: os vencidos aparecem no Hoje e na tela Revisões.</li>
      </ul>` },

  { id: "questoes", grupo: "Praticar", titulo: "Questões (múltipla escolha e Certo/Errado)", html: `
      <p>Banco de questões numa tela só: o <b>seletor</b> no topo alterna entre <b>Múltipla escolha</b> e <b>Certo/Errado</b>.</p>
      <ul>
        <li><b>Treino</b>: responda, veja o gabarito e o comentário; o erro vai para o <b>Caderno de Erros</b>.</li>
        <li><b>Filtros</b> por tópico e situação (pendentes/acertei/errei) e o botão <b>Treinar erros</b> (refaz as erradas em branco).</li>
        <li><b>Adicionar</b>: digitar/colar, importar de arquivo, ou extrair/gerar com IA a partir de um material.</li>
        <li><b>Modo foco</b>: uma a uma, sem distração, com correção imediata, comentário da IA e placar; no computador, teclas 1 a 4 (ou C/E) respondem e Espaço avança.</li>
        <li>Para prova cronometrada com gabarito só no fim, use <b>Simulados</b>.</li>
      </ul>` },

  { id: "discursiva", grupo: "Praticar", titulo: "Escrita", html: `
      <p>Tudo que se escreve à mão numa prova: <b>discursiva</b>, <b>redação</b> e <b>sentença</b> (cível e criminal). Escreva o enunciado e a sua resposta e peça a <b>correção</b> (IA) no nível de um examinador de banca.</p>
      <ul>
        <li>Discursiva e redação: correção em <b>Macroestrutura</b> (conteúdo e base legal), <b>Mesoestrutura</b> (coesão e proporção), <b>Microestrutura</b> (erros gramaticais um a um) e <b>Nota 0 a 10</b> com memória de cálculo.</li>
        <li><b>Sentença</b>: o enunciado é um <b>caso</b> com as peças do processo, e a correção vem por <b>itens esperados</b>: como o espelho da banca : , com dosimetria em três fases no criminal. Tem <b>cronômetro de 4 h</b>, o tempo real da prova.</li>
        <li><b>Foto da resposta manuscrita</b>: escreva à mão, fotografe e a Visão transcreve para o campo.</li>
        <li>Offline, dá métricas estruturais.</li>
        <li>Dá para <b>gerar o tema ou o caso</b> com IA (de um tópico, de um material, de uma matéria que você digita ou aleatório), transformar a correção em flashcard ou enviar ao Caderno de Erros.</li>
        <li>No <b>histórico</b>, o botão <b>Comparar</b> põe a sua resposta e a correção lado a lado.</li>
      </ul>` },

  { id: "simulados", grupo: "Praticar", titulo: "Simulados", html: `
      <p>Tela única para <b>fazer</b> e <b>acompanhar</b> simulados.</p>
      <ul>
        <li><b>Fazer</b>: monte um simulado (múltipla escolha e/ou Certo/Errado) a partir dos filtros, responda <b>cronometrado</b> e veja gabarito e desempenho (geral e por disciplina) só <b>no fim</b>, como numa prova real.</li>
        <li><b>Histórico</b>: sua evolução: os simulados feitos aqui entram sozinhos, e dá para <b>registrar um simulado externo</b>.</li>
        <li>Mostra total de simulados, questões, média, melhor resultado e a curva ao longo do tempo.</li>
      </ul>` },

  { id: "central-revisoes", grupo: "Revisar", titulo: "Revisões (a central)", html: `
      <p>A tela <b>Revisões</b> reúne <b>tudo o que vence</b> num lugar só (tópicos, resumos, mapas, lei/jurisprudência e flashcards) como uma visão sincronizada: fez a revisão em qualquer tela, some daqui.</p>
      <ul>
        <li><b>Filtros</b> por status (atrasadas/hoje/próximas/concluídas), disciplina e tipo; reprograme, conclua ou traga as atrasadas para hoje.</li>
        <li><b>Baixa graduada</b>: ao concluir, avalie: <b>Esqueci</b> (reinicia a curva, volta em 24h), <b>Lembrei</b> (sobe um degrau) ou <b>Fácil</b> (sobe dois).</li>
        <li><b>Revisar tudo em foco</b>: percorre as vencidas uma a uma, no modo foco: tente recordar, revele o conteúdo e avalie (no computador, teclas 1/2/3 e Espaço pula). Tem cronômetro e placar.</li>
        <li>Ao <b>final da sessão em foco</b>, dá para <b>emendar os flashcards</b> vencidos: fecha o dia num funil só.</li>
        <li>Mostra a <b>taxa de conclusão</b> (30 dias).</li>
      </ul>` },

  { id: "flashcards", grupo: "Revisar", titulo: "Flashcards", html: `
      <p>Revisão espaçada no nível do card (SRS).</p>
      <ul>
        <li>Ao revisar, avalie <b>Errei / Difícil / Bom / Fácil</b>: intervalos fixos por nota (1 / 7 / 15 / 30 dias).</li>
        <li>Crie manualmente (frente ; verso), importe de arquivo, ou gere: do material (IA) e das questões (offline).</li>
        <li>Na revisão dá para <b>comentar com IA</b> (explica o porquê) e mandar ao Caderno de Erros.</li>
        <li><b>Modo foco</b>: revisão imersiva, sem distração, com virada do card e placar; no computador, teclas 1 a 4 dão a nota, Espaço vira e as setas navegam.</li>
      </ul>` },

  { id: "revtopico", grupo: "Revisar", titulo: "Revisão de Tópicos", html: `
      <p>A curva do esquecimento no nível do <b>tópico estudado</b> (não do card). Não é um item da barra: chegue pela tela <b>Revisões</b> ou pelo hub do Hoje. Opcional (liga nas Configurações).</p>
      <ul>
        <li>Cada sessão de Estudo entra na fila em 24h.</li>
        <li>Ao revisar, escolha <b>só reler</b> as palavras-chave ou <b>escrever de memória</b> (recordação ativa, com avaliação por IA opcional).</li>
        <li>Depois, <b>Esqueci/Lembrei/Fácil</b> reagendam na escada 1·7·15·30·60·120.</li>
        <li>O que se relê vem dos grifos amarelos (Importante), do resumo ou do material.</li>
      </ul>` },

  { id: "caderno", grupo: "Revisar", titulo: "Caderno de Erros", html: `
      <p>Junta os erros de questões (automático) e os erros manuais que você adicionar.</p>
      <ul>
        <li>Classifique por <b>motivo</b> (Não sabia / Esqueci / Interpretação / Distração-Pegadinha), filtre e ordene.</li>
        <li>Dá para <b>comentar com IA</b> e gerar flashcard do erro.</li>
        <li>Tirar um erro do caderno não apaga a tentativa (o aproveitamento continua valendo).</li>
        <li><b>Refazer em foco</b>: reabre as questões erradas do filtro atual, uma a uma, em branco; quando você acerta, o erro sai do caderno.</li>
      </ul>` },

  { id: "dossie", grupo: "Recursos que atravessam as telas", titulo: "Dossiê por tópico (pasta viva)", html: `
      <p>Reúne, resumido e linkado, tudo de um tópico: materiais, resumos, marcações, lei/jurisprudência, pontos que mais caem, questões e desempenho, erros, flashcards, tarefas e sessões.</p>
      <ul>
        <li><b>Selecione qualquer item</b> para abri-lo na tela dele (deep-link).</li>
        <li>Os números do topo rolam até a seção; seções longas vêm recolhidas ("ver mais/menos").</li>
        <li>Na <b>impressão</b> você escolhe quais seções incluir, e elas saem sempre integrais.</li>
      </ul>` },

  { id: "marcacao", grupo: "Recursos que atravessam as telas", titulo: "Marcação tricromática", html: `
      <p>Grifos com significado <b>fixo</b>, o mesmo em todo o app: <b>amarelo</b> = Importante · <b>verde</b> = Entendi / revisar · <b>vermelho</b> = Cai em prova. Na Lei Seca e na Jurisprudência há ainda o <b>azul</b> (prazos e valores), cores de uso livre (roxo, laranja) e <b>comentários</b> em trechos.</p>
      <ul>
        <li>Funciona em <b>Lei Seca, Jurisprudência, Resumos e Material</b>: <b>selecione o texto</b> e o menu flutuante aparece.</li>
        <li><b>Auto</b> marca prazos (azul) e palavras restritivas (laranja) offline; a IA pode sugerir os trechos importantes (amarelo).</li>
        <li>Modos de leitura: texto completo, só as marcas e Recordar (lacunas).</li>
        <li>Os grifos amarelos (Importante) alimentam a Revisão de Tópicos; tudo se agrega no Dossiê do tópico.</li>
        <li>As cores são configuráveis (daltonismo).</li>
      </ul>` },

  { id: "impressao", grupo: "Recursos que atravessam as telas", titulo: "Impressão (e o que incluir)", html: `
      <p>O botão <b>Imprimir</b> (canto superior direito de cada tela) abre o diálogo de impressão / salvar em PDF, respeitando os <b>filtros da tela</b>. Antes, você escolhe o que incluir:</p>
      <ul>
        <li><b>Flashcards</b>: frente e verso, ou só a frente (folha de auto-teste).</li>
        <li><b>Questões / Certo-Errado</b>: com ou sem o gabarito.</li>
        <li><b>Caderno de Erros</b>: com/sem a resposta certa e o comentário da IA.</li>
        <li><b>Lei Seca / Jurisprudência</b>: o modo atual ou metas + memória, com ou sem o trecho.</li>
        <li><b>Dossiê e Acompanhamento</b>: você escolhe quais seções/quadros entram.</li>
      </ul>
      <p>Os realces coloridos saem como <b>negrito + sublinhado</b>, para não sumirem em preto e branco.</p>
      <p><b>PDF</b>: para exportar o caderno, um resumo ou uma lista em PDF, use <b>Imprimir</b> e escolha <b>Salvar como PDF</b> no diálogo. No Caderno, o botão Imprimir fica no topo da página.</p>` },

  { id: "aparencia", grupo: "Recursos que atravessam as telas", titulo: "Aparência e leitura (tema, letra e cor do grifo)", html: `
      <ul>
        <li><b>Tema claro ou escuro</b>: para mudar o tema, use o botão de tema na barra do topo, que alterna entre os dois; a escolha fica lembrada.</li>
        <li><b>Tamanho da letra</b>: no modo foco de Questões, Certo/Errado, Simulado, Flashcards e Revisões, use <b>A−</b> e <b>A+</b> (ou as teclas − e +); a leitura em foco da Lei Seca tem o próprio <b>Aa</b>; no Caderno, o seletor de tamanho da barra muda a letra do trecho selecionado.</li>
        <li><b>Cor do grifo</b>: selecione o texto e escolha a cor no menu flutuante (Lei Seca, Jurisprudência, Resumos e Material) ou nas amostras de cor da barra do Caderno. Para mudar as cores da marcação, vá em Configurações → <b>Cores da marcação</b>, que tem também uma paleta para daltonismo.</li>
      </ul>` },

  { id: "novidades", grupo: "Recursos que atravessam as telas", titulo: "Novidades da versão", html: `
      <p>O item <b>Novidades</b>, no menu lateral, mostra o que mudou em cada versão do aplicativo; um ponto avisa quando há novidade que você ainda não viu.</p>` },

  { id: "assistente", grupo: "Recursos que atravessam as telas", titulo: "Mentor em conversa", html: `
      <p>A <b>conversa com o Mentor</b> abre pelo botão do robô na barra do topo (ao lado do cronômetro), em qualquer tela; na tela Mentor IA, no computador, ela fica fixa ao lado do plano. A paleta (Ctrl+K, ou a busca no topo do celular) também tem <b>Continuar conversa com o Mentor</b>. É a <b>mesma persona</b> da tela Mentor IA, com <b>memória entre sessões</b> (a conversa continua de onde parou; <b>Limpar conversa</b> apaga).</p>
      <ul>
        <li><b>De onde vem a resposta</b>: primeiro do <b>seu conteúdo</b> (materiais, resumos, Lei Seca, Jurisprudência, aulas transcritas, questões e flashcards) e deste guia; cada trecho usado aparece com a origem e um botão para abrir a página. Se não houver nada sobre o assunto, a resposta vem do <b>conhecimento geral da IA</b>, e o Mentor avisa. A <b>web</b> só entra com o botão <b>Buscar na web</b> ligado (desligado por padrão).</li>
        <li><b>Gerar</b>: questões de múltipla escolha, itens Certo/Errado, flashcards (inclusive de um artigo ou súmula), resumo e mapa mental. O Mentor procura a fonte no seu conteúdo (pelo nome do material, pelo tópico vinculado ou por palavras dentro do texto). Sem fonte, ele diz o que existe para você apontar; questões sem fonte só saem se você pedir, marcadas <b>Sem fonte · confira</b>.</li>
        <li><b>Arquivos anexados no chat</b>: o clipe ao lado do campo (ou arrastar para o painel) aceita PDF, Word, Excel, CSV, PowerPoint, texto e imagem, vários de uma vez, com a mesma leitura do Estúdio de geração. Os anexos valem para as perguntas e para gerar questões, itens C/E, flashcards, resumo ou mapa (“crie 10 questões deste arquivo”). Ficam só nesta conversa: não são salvos no app nem enviados à nuvem, e à IA vão só os trechos usados em cada pedido.</li>
        <li><b>Vários materiais já salvos de uma vez</b>: o pedido abre o <b>Estúdio de geração</b> em <b>Várias fontes</b>, onde você marca as fontes e ajusta quantidade, nível e forma.</li>
        <li><b>Organizar e registrar</b>: tarefa no Planejamento, revisão de tópico, lembrete, meta de leitura de lei ou jurisprudência, metas de horas, data da prova, tópico concluído, sessão de estudo, cronômetro, erro no Caderno de Erros, análise do progresso e abrir qualquer tela.</li>
        <li><b>Nada acontece sozinho</b>: toda ação é proposta e só roda depois do seu <b>Confirmar</b>.</li>
        <li>A lista completa, com exemplos prontos para completar, está em <b>Tudo o que o Mentor faz</b>, no começo da conversa.</li>
      </ul>` },

  { id: "perfis", grupo: "Recursos que atravessam as telas", titulo: "Vários concursos (trocar de concurso)", html: `
      <p>O app guarda <b>mais de um concurso</b>. Cada um tem o <b>seu próprio</b> edital, materiais, questões, flashcards, resumos, mapas, sessões, histórico, metas e data da prova: nada se mistura entre eles.</p>
      <ul>
        <li><b>Onde trocar</b>: no <b>nome do concurso</b>, no alto da tela. No celular ele fica no topo do menu lateral (botão "Mais"). O menu lista os concursos, com o atual marcado, e traz <b>Novo concurso</b>, <b>Renomear este</b> e <b>Remover este</b>.</li>
        <li><b>O que é compartilhado</b> (vale em todos): tema, chave e provedor de IA, notificações, pomodoro e som, cores da marcação, barra lateral, dias de folga e feriado, apelidos de leis, lembretes e as bancas cadastradas.</li>
        <li><b>O que é de cada concurso</b>: tudo o que é estudo, mais metas, data da prova, diagnóstico por disciplina, disciplinas adiadas, bancas preferidas, atalhos e o plano do Mentor.</li>
        <li><b>Criar um novo</b> não mexe no atual: o novo nasce vazio e pede o concurso/banca, como no primeiro uso. Se criou sem querer, a própria tela oferece voltar ao anterior ou descartar.</li>
        <li><b>Remover</b> apaga o edital, os materiais e todo o histórico <b>daquele</b> concurso: os outros não são afetados. Não dá para desfazer, e o app nunca fica sem nenhum concurso.</li>
        <li><b>Cronômetro rodando</b> ao trocar? O app avisa antes: o tempo em andamento seria contado para o concurso errado.</li>
      </ul>` },

  { id: "sincronizacao", grupo: "Recursos que atravessam as telas", titulo: "Como tudo se sincroniza", html: `
      <p>Os módulos conversam entre si:</p>
      <ul>
        <li><b>Deep-links do Dossiê</b>: selecionar um item abre a tela dele já apontando para ele.</li>
        <li><b>Meta de lei/juris e Tarefa</b>: criar a meta gera a tarefa no Planejamento; concluir de um lado conclui do outro; remover apaga o par.</li>
        <li><b>Sessão e Tarefa</b>: ao registrar/editar uma sessão você pode vinculá-la a uma tarefa (e concluí-la).</li>
        <li><b>Marcações → Dossiê</b>: os grifos de todas as fontes do tópico aparecem agregados; os grifos amarelos (Importante) viram material da Revisão de Tópicos.</li>
        <li><b>Relevância e cobertura</b>: a relevância é a mesma no Edital e no Dossiê; cobertura = tópicos concluídos (vale para Edital, Acompanhamento e Mentor).</li>
        <li>Ao <b>apagar</b>, os vínculos são limpos: remover tópico/disciplina desvincula (não apaga) o conteúdo; remover material/resumo limpa as marcações e o tira da busca por significado.</li>
      </ul>` },

  { id: "ia-offline", grupo: "IA, dados e privacidade", titulo: "O que usa IA e o que é offline", html: `
      <p>O <b>essencial funciona offline</b>: registrar estudo, edital, materiais (texto), questões, flashcards, caderno de erros, resumos, marcação automática, busca por palavra exata e revisões espaçadas.</p>
      <ul>
        <li><b>Usam IA conectada</b>: gerar/comentar/corrigir (questões, flashcards, redação), Visão/OCR, leitura de edital e do plano do cursinho em PDF, busca por significado, sugestões de palavras-chave/incidência e a análise/cronograma do Mentor.</li>
        <li>Provedor instável? O app tenta <b>outro modelo</b> e a <b>chave reserva</b> automaticamente; se o Google estiver sobrecarregado, <b>espera e refaz o pedido sozinho</b>, avisando na tela.</li>
        <li>O seu material é a <b>base e o foco</b> da IA, não o limite: ela pode trazer o conhecimento jurídico ligado ao tema, identificado, e uma <b>segunda leitura da IA</b> confere o que foi gerado. Material sem teoria, só com exercícios já resolvidos, vira questões e flashcards <b>elaborados pelo tema</b>.</li>
        <li>Você conecta a IA em <b>Configurações → IA</b>, com a sua própria chave: a chave de API do Gemini (gratuita no Google AI Studio) vai no campo <b>Sua chave do Gemini</b>.</li>
        <li>Ao gerar questões ou flashcards, escolha <b>quantidade</b> e <b>nível</b>; a banca e o cargo não são enviados à IA.</li>
        <li>Ao gerar questões e flashcards, o app retira do material as <b>questões de prova que reconhece</b>. Isso reduz o envio de questões reais à IA, mas não o impede em todos os casos. Teoria misturada às questões pode sair junto, e um trecho selecionado nessa parte não é usado. O treino “letra da lei”, na Lei Seca, usa outro gerador e não passa por esse filtro nem pela checagem automática das questões.</li>
      </ul>` },

  { id: "dados", grupo: "IA, dados e privacidade", titulo: "Dados, backup e privacidade", html: `
      <p>Seus dados ficam <b>no seu dispositivo</b> (navegador: localStorage; app desktop: SQLite). Nada é enviado a um servidor do app. Quando você usa um recurso de IA, apenas o conteúdo daquela operação vai ao provedor que você conectou.</p>
      <ul>
        <li>Configurações está em <b>abas</b>: <b>Estudo &amp; prova</b> (metas, dias, revisão de tópicos, desempenho), <b>IA</b>, <b>Aparência</b> (tema Claro/Escuro, paleta de cores: Floresta, Azul, Neutra ou Ameixa : , notificações, cores da marcação, barra lateral) e <b>Dados &amp; concurso</b> (concurso, sincronização na nuvem, backup e a zona de risco do "apagar tudo").</li>
        <li>As Configurações <b>salvam automaticamente</b> conforme você mexe.</li>
        <li>Em <b>Dados &amp; concurso</b> você pode <b>exportar</b> (backup), <b>importar</b> e <b>apagar</b> tudo.</li>
        <li>As <b>notificações</b> (lembrete diário, revisões, inatividade, marcos) são opcionais e só disparam no app desktop.</li>
      </ul>` },

  { id: "sync-nuvem", grupo: "IA, dados e privacidade", titulo: "Sincronização entre celular e computadores", html: `
      <p>Opcional e <b>gratuita</b>: mantenha os mesmos dados no <b>celular</b> e nos <b>computadores</b>, por uma <b>senha</b>. Fica em <b>Configurações → Dados &amp; concurso → Sincronização: celular e computadores</b>.</p>
      <ul>
        <li><b>Como ligar</b>: escolha uma <b>senha</b> (uma frase fácil de lembrar) e digite-a <b>uma vez em cada aparelho</b>. A partir daí sincroniza sozinho. <b>ao abrir</b> e <b>ao fechar</b>: e há o botão <b>Sincronizar agora</b>.</li>
        <li><b>Uma senha para tudo</b>: o cofre é da sua conta, não de um concurso. O aparelho onde você digitar a senha recebe <b>todos os seus concursos</b>: não precisa repetir a cada um.</li>
        <li><b>Esqueceu a senha?</b> Não há recuperação. Ninguém a guarda. Saídas: (a) num aparelho ainda conectado, <b>Configurações → Dados → Ver senha</b> mostra a que está salva ali; (b) sem nenhum conectado, use <b>Backup completo</b> num aparelho e <b>Importar backup</b> no outro, que não pede senha; (c) se os dados já estão no aparelho, escolha uma <b>senha nova</b>: ela cria um cofre novo. Ao conectar, preencha o campo <b>Dica</b>: ela fica no aparelho e aparece ao reconectar.</li>
        <li><b>Privacidade</b>: a senha <b>cifra</b> tudo de ponta a ponta; nem nós nem o serviço de nuvem conseguem ler. A senha <b>não sai do aparelho</b> e <b>não tem recuperação</b>: se esquecer, escolha outra (cada aparelho mantém a cópia local).</li>
        <li><b>PDFs</b>: os arquivos originais <b>ficam em cada aparelho</b> (não sobem); o <b>texto extraído</b> sincroniza normalmente, então o material segue legível e pesquisável.</li>
        <li><b>Conflito</b>: vence o <b>mais recente</b>. Se um aparelho quase vazio fosse apagar um cheio, o app <b>para e pergunta</b> antes, guardando uma cópia de segurança.</li>
        <li><b>Uma cópia à parte</b>: em <b>Configurações → Dados</b>, o <b>Backup completo</b> baixa um arquivo com tudo, para você guardar onde quiser.</li>
      </ul>` },

  { id: "plataformas", grupo: "IA, dados e privacidade", titulo: "Onde usar: computador, navegador e celular", html: `
      <p>Você usa o Mentor no computador e no celular com os <b>mesmos dados</b> (basta ligar a sincronização por senha). A tabela diz o que já foi <b>testado</b> em cada lugar e o que <b>ainda não</b>: o app não promete o que não foi conferido.</p>
      <table class="guia-tab">
        <thead><tr><th>Onde</th><th>Situação</th><th>O que saber</th></tr></thead>
        <tbody>
          <tr><td><b>Aplicativo para Windows</b></td><td>Testado (é o principal)</td><td>A versão mais completa: arquivos na pasta, notificações do sistema e atualização automática.</td></tr>
          <tr><td><b>Navegador no computador</b> (Chrome, Edge)</td><td>Testado</td><td>Igual ao aplicativo, menos os recursos nativos acima; nesses casos o app avisa "melhor no aplicativo".</td></tr>
          <tr><td><b>Aplicativo para Mac</b></td><td>Gerado, ainda <b>não testado</b> num Mac</td><td>Sem assinatura da Apple: na primeira vez, abra por Ajustes › Privacidade e Segurança › "Abrir Mesmo Assim". Ainda sem atualização automática: baixe a versão nova.</td></tr>
          <tr><td><b>Android</b> (Chrome)</td><td>Ainda <b>não testado</b> em aparelho</td><td>Instale por "Adicionar à tela inicial". Instalado, o Mentor aparece no "Compartilhar" de outros apps (o texto cai em "Mandar para o Mentor"). A gravação de aula pode parar com a tela apagada; o app avisa e guarda o que já gravou.</td></tr>
          <tr><td><b>iPhone e iPad</b> (Safari)</td><td>Ainda <b>não testado</b> em aparelho</td><td>Instale por Compartilhar › "Adicionar à Tela de Início". Não aparece no "Compartilhar" de outros apps (o iOS não permite a apps da web). A gravação para ao bloquear a tela ou trocar de app. Sem instalar, o Safari pode apagar dados de site sem uso por 7 dias: instale e mantenha a sincronização ligada.</td></tr>
        </tbody>
      </table>
      <p class="muted small">Dica: monte e importe no computador e use o celular para revisar nos intervalos; a senha mantém os dois em dia. A tabela é atualizada à medida que cada aparelho é testado de verdade.</p>` },
];

// Versão para busca: título + texto puro (sem tags) de cada seção.
function textoPuro(html) {
  return html.replace(/<[^>]+>/g, " ").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
}
export function guiaSecoesBusca() {
  return GUIA.map((s) => ({ titulo: s.titulo, texto: textoPuro(s.html) }));
}

// Busca no guia (Frente 63, C8): mesmas palavras vazias de busca.js (tokens) e comparação por radical
// (as 5 primeiras letras sem acento: «sincronizar» casa «sincronização»). Exige 2 termos relevantes da
// pergunta na seção (3 fora de pergunta sobre o app, D-64g); pergunta com 1 termo só passa se ele for termo de app. Devolve até 2 seções no formato
// do chat ({origem, trecho}). Heurística, não entende a frase.
const radical = (w) => w.slice(0, 5);
// Frente 64: aceita o plural («backups», «telas», «botões»…). Com a D-64g, pergunta não reconhecida como sobre o
// app exige 3 termos, e «Como faço backups dos dados?» perdia o guia que «backup» achava (teste-consistencia-63).
// Frente 65 (D-65b, opção e): termos de tela sem uso jurídico comum (imprimir, caderno, flashcards, cronômetro,
// novidades, letra); as palavras ambíguas («plano», «edital», «simulado», «revisão», «PDF», «restaurar») só
// com contexto de uso pessoal («meu plano», «plano de estudos», «gerar PDF», «restaurar meus dados»); e
// «importar/exportar» só com objeto do app («exportar mercadorias» é direito). Soltas, essas palavras faziam 8 de 20
// perguntas de direito puxarem o guia (conjunto da frente 65). D-65g: «celular» saiu (vocabulário jurídico também:
// «dados digitais extraídos do celular do investigado» virava pergunta sobre o app). Heurística.
const TERMOS_APP = /\b(ia|chaves?|api|gemini|sincroniz\w*|nuvem|backups?|telas?|bot[aã]o|bot[õo]es|configura\w*|aplicativos?|app|mentor|offline|cofre|atalhos?|perfil|perfis|imprim\w*|caderno|flashcards?|cron[oô]metro|novidades|letra|(?:meus?|minhas?)\s+(?:\w+\s+)?(?:planos?|edital|simulados?|revis\w*|dados|provas?)|planos?\s+de\s+estudos?|(?:gerar|gero|exportar|exporto|salvar|baixar)\s+(?:um\s+|o\s+|em\s+)?pdf|restauro|restaurar\s+(?:meus|os)\s+dados|(?:importar|importo|exportar|exporto)\s+(?:(?:um|uma|o|a|os|as|meus?|minhas?)\s+)?(?:pdfs?|arquivos?|materia\w*|resum\w*|quest\w*|dados|backups?|flashcards?|aulas?|planilhas?|docs?|word))\b/i;
export function perguntaSobreApp(q) { return TERMOS_APP.test(String(q || "")); }
// Frente 64 (D-64f): palavras comuns de pergunta que casavam com o texto do guia em perguntas de direito
// («onde» + «dívida» → seção «Lei Seca · Jurisprudência»). Saem da busca do guia, e só dela. Heurística:
// lista fixa, sem acento (como `tokens` devolve), validada num conjunto de perguntas separado.
// Frente 65 (D-65b): «banca», «concurso» e «questão» são vocabulário comum às perguntas de direito e às do app
// («A banca pode anular questão de concurso?» casava 3 termos com «Vários concursos»): não contam como termo.
// D-65e (b): «mesmo/mesma/mesmos/mesmas» também («documentos digitalizados… mesmo valor… originais» casava 3 termos
// com «Sincronização»). Validada num terceiro conjunto cego, fixado antes desta mudança.
const GENERICAS_GUIA = new Set(["onde", "quando", "quais", "qual", "caso", "casos", "meus", "minha", "minhas", "meu", "pode", "posso", "deve", "devo", "sobre", "partir", "funciona", "fazer", "faco", "vejo", "usar", "entre", "regra", "feito", "isso", "banca", "bancas", "concurso", "concursos", "questao", "questoes", "mesmo", "mesma", "mesmos", "mesmas"]);
export function buscarNoGuia(query) {
  const termos = [...new Set(tokens(query).filter((w) => w.length >= 4 && !GENERICAS_GUIA.has(w)).map(radical))];
  if (!termos.length) return [];
  if (termos.length === 1 && !perguntaSobreApp(query)) return [];
  // D-64g (aprovada pela auditora no Portão 3): fora de pergunta sobre o app, 3 termos em comum (no conjunto novo
  // de perguntas, com 2 o guia ainda entrava em 3 de 15 de direito: «propor/ação», «súmula vinculante»…).
  const min = termos.length === 1 ? 1 : perguntaSobreApp(query) ? 2 : 3;
  const scored = guiaSecoesBusca()
    .map((s) => {
      const alvo = new Set(tokens(s.titulo + " " + s.texto).map(radical));
      let score = 0;
      for (const t of termos) if (alvo.has(t)) score++;
      return { s, score };
    })
    // D-65f (h) e D-65g (k): fora de pergunta sobre o app, a seção também precisa casar MAIS DA METADE dos termos da pergunta
    // («A cópia digitalizada da procuração substitui o original…» casava 3 de 7 termos com «Sincronização» por
    // coincidência de radical: cópia, digit…, origi…; «citação por edital…» casava 3 de 6 com «Caderno», um empate). Regra
    // estrutural; o «mais da metade» foi ajustado depois de ver o quarto conjunto cego (não é validação cega).
    .filter((x) => x.score >= min && (perguntaSobreApp(query) || x.score * 2 > termos.length))
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, 2).map((x) => ({
    origem: "Guia do sistema · " + x.s.titulo.replace(/^[^A-Za-zÀ-ú]+/, ""),
    trecho: x.s.texto.slice(0, 600),
  }));
}
