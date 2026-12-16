// Frente 65 (D-65b, D-65e, D-65f, D-65g): recall do guia do app sem puxar o guia em pergunta de direito.
// Conjuntos (cópias de RECONSTRUCAO/65_FECHAMENTO_PRE_RELEASE/linha-base/, onde estão com hash):
//  · «65» (20 + 20), fixado nos Portões 1 e 2 (as opções foram desenhadas depois de vê-lo);
//  · «cego2» (15 + 15), «cego3» (15 + 15) e «cego4» (30 + 30), fixados com hash ANTES de cada mudança. Validação cega:
//    o cego2 reprovou a opção (e) e o cego3 a (e+f), por 1 pergunta cada; o cego4 reprovou (e+f+h) por 2. A versão
//    final (k: sem «celular» e «mais da metade») foi ajustada DEPOIS de ver o cego4: nenhum conjunto a valida às cegas.
// Pisos de recall de app: o observado na versão final, que é ≥ o da main 20b3b8a em todos (65: 9 · cego2: 3 ·
// cego3: 8 · cego4: 16). Heurística: a busca é por termos e radical de 5 letras.
import { buscarNoGuia, perguntaSobreApp } from "../src/guia.js";

let ok = 0, falhas = 0;
const t = (nome, cond, extra = "") => { if (cond) ok++; else { falhas++; console.log(`FALHA ${nome}${extra ? " · " + extra : ""}`); } };

const CONJUNTOS = {
  "65": { piso: 12, direito: [
    "Cabe revisão criminal depois da morte do condenado?",
    "O plano de saúde pode negar cobertura de tratamento fora do rol da ANS?",
    "Quais são os requisitos do edital de licitação na Lei 14.133?",
    "O negócio jurídico simulado é nulo ou anulável?",
    "Como funciona a restauração de autos no processo civil?",
    "Qual o prazo para impugnar o edital de concurso público?",
    "A revisão do contrato por onerosidade excessiva exige fato imprevisível?",
    "O plano diretor é obrigatório para cidades com mais de 20 mil habitantes?",
    "Cabe mandado de segurança contra ato do pregoeiro?",
    "A prova emprestada pode ser usada no processo penal?",
    "O documento eletrônico em PDF tem validade como prova escrita?",
    "Quais são as hipóteses de revisão da pensão alimentícia?",
    "Quando o servidor tem direito à revisão geral anual da remuneração?",
    "O que caracteriza a simulação relativa?",
    "Quais tributos incidem quando a empresa vai exportar mercadorias?",
    "O cadastro positivo depende de autorização do consumidor?",
    "Quando o juiz pode restaurar a eficácia de uma tutela de urgência revogada?",
    "Como se faz o planejamento sucessório por holding familiar?",
    "A banca examinadora pode anular questão de concurso após o resultado?",
    "Qual o prazo de validade de um concurso público?"
  ], app: [
    "Como gero um PDF do meu caderno?",
    "Como restauro meus dados depois de formatar o computador?",
    "Onde vejo meu plano de estudos da semana?",
    "Como cadastro o edital do meu concurso?",
    "Como monto um simulado com questões de várias disciplinas?",
    "Onde ficam as revisões marcadas para hoje?",
    "Como imprimir um resumo?",
    "Como mudo a data da minha prova?",
    "Como apago uma questão que criei?",
    "Onde acompanho meu percentual de acertos por disciplina?",
    "Como gravar o áudio de uma aula?",
    "Como transformo um trecho grifado em flashcard?",
    "Posso usar o Mentor no celular?",
    "Como lanço manualmente o tempo de estudo de hoje?",
    "Como desfazer uma alteração no caderno?",
    "Onde vejo as novidades da última versão?",
    "Como reorganizar a ordem dos tópicos do edital?",
    "Como pausar o cronômetro de estudo?",
    "Onde altero o tamanho da letra?",
    "Como importar questões de um arquivo do Word?"
  ] },
  cego2: { piso: 8, direito: [
    "Qual o prazo para ajuizar revisão de benefício previdenciário?",
    "O plano de recuperação judicial pode ser alterado depois de aprovado?",
    "A publicação do edital de leilão judicial precisa ocorrer com quantos dias de antecedência?",
    "Quem pode alegar a simulação de um contrato de compra e venda?",
    "Como importar provas produzidas em outro processo?",
    "Cabe agravo contra decisão que indefere a produção de prova pericial?",
    "A banca pode exigir exame psicotécnico sem previsão em lei?",
    "Quais são os efeitos da sentença que julga a ação de consignação em pagamento?",
    "O que é a revisão judicial do aluguel e quando pode ser pedida?",
    "Qual o prazo da prescrição da pretensão executória no processo penal?",
    "Como funciona a restituição de coisas apreendidas no processo penal?",
    "O planejamento tributário abusivo pode ser desconsiderado pelo fisco?",
    "Quais documentos digitalizados têm o mesmo valor dos originais?",
    "A questão prejudicial externa suspende o processo civil?",
    "O candidato aprovado dentro das vagas do concurso tem direito à nomeação?"
  ], app: [
    "Como salvo meu resumo em PDF?",
    "Como restauro uma cópia de segurança?",
    "Onde mudo meu plano de estudos?",
    "Onde vejo o edital que cadastrei?",
    "Como refaço um simulado que já fiz?",
    "Onde vejo minhas revisões atrasadas?",
    "Como imprimo meus flashcards?",
    "Onde aparece a contagem de dias para a prova?",
    "Como apagar um flashcard?",
    "Onde vejo meu desempenho na semana?",
    "Como anexar um arquivo no chat?",
    "Como mudar a cor de um grifo?",
    "Posso usar o app em dois computadores?",
    "Como zerar o cronômetro?",
    "Como trocar a fonte do caderno?"
  ] },
  cego3: { piso: 13, direito: [
    "O mesmo fato pode gerar condenação penal e sanção administrativa?",
    "A cópia digitalizada da procuração substitui o original no processo eletrônico?",
    "Quando a assinatura eletrônica tem validade jurídica?",
    "Quais dados pessoais são considerados sensíveis pela LGPD?",
    "Pode o empregador monitorar o e-mail corporativo do empregado?",
    "Qual o prazo para o consumidor desistir de compra feita pela internet?",
    "O que é o princípio da mesma razão, mesmo direito?",
    "Cabe usucapião de bem público dominical?",
    "A sentença arbitral precisa ser homologada pelo Judiciário?",
    "Quais são os requisitos da tutela de evidência?",
    "O aviso prévio proporcional se aplica ao empregado que pede demissão?",
    "Como se conta o prazo em dias úteis no processo civil?",
    "Quando o réu pode ser citado por meio eletrônico?",
    "O que é a teoria do adimplemento substancial?",
    "Quais atos de improbidade exigem dolo após a Lei 14.230?"
  ], app: [
    "Como sincronizar o celular com o computador?",
    "Onde vejo os flashcards que errei?",
    "Como imprimir o caderno inteiro?",
    "Como mudo o meu plano de estudos para outra semana?",
    "Onde fica o botão para gerar questões?",
    "Como recuperar meus dados num aparelho novo?",
    "O app avisa quando tenho revisões vencidas?",
    "Como trocar a chave do Gemini?",
    "Onde ajusto o tamanho da letra do caderno?",
    "Como funciona o cronômetro de estudo?",
    "Posso usar o Mentor sem internet?",
    "Como exportar meus flashcards?",
    "Onde ficam as novidades do aplicativo?",
    "Como importar um material em PDF?",
    "Como fazer um backup dos meus resumos?"
  ] },
  cego4: { piso: 19, direito: [
    "O contrato celebrado por menor de 16 anos é nulo ou anulável?",
    "Qual o prazo decadencial para propor mandado de segurança?",
    "A citação por edital exige o esgotamento das tentativas de localização do réu?",
    "Cabe dano moral pela simples inscrição indevida em cadastro de inadimplentes?",
    "Quando o crime de furto admite o privilégio do § 2º do art. 155 do CP?",
    "O servidor público em estágio probatório pode ser exonerado sem processo administrativo?",
    "Quais bens são impenhoráveis segundo o art. 833 do CPC?",
    "A união estável pode ser reconhecida entre pessoas casadas separadas de fato?",
    "O que é a responsabilidade civil pela perda de uma chance?",
    "Quando a prisão preventiva pode ser decretada de ofício pelo juiz?",
    "Qual a diferença entre tributo e multa tributária?",
    "A gravação de conversa feita por um dos interlocutores é prova lícita?",
    "O cônjuge sobrevivente concorre com os descendentes no regime da comunhão parcial?",
    "Quais são os requisitos da ação popular?",
    "O que é a reclamação constitucional ao STF?",
    "A cópia autenticada de documento particular tem o mesmo valor probatório do original?",
    "O empregado pode ser despedido por justa causa por abandono de emprego após quantos dias?",
    "Qual o prazo para o recurso de apelação no processo civil?",
    "Como funciona o incidente de resolução de demandas repetitivas?",
    "Quando a pessoa jurídica responde por crime ambiental?",
    "A arrematação de imóvel em leilão judicial transfere as dívidas de condomínio?",
    "O que caracteriza o abuso de direito no Código Civil?",
    "É possível revisar a prestação de alimentos por mudança de emprego do devedor?",
    "Os dados digitais extraídos do celular do investigado exigem autorização judicial?",
    "O registro eletrônico de ponto substitui o cartão manual na Justiça do Trabalho?",
    "Qual a natureza jurídica da fiança?",
    "Quando cabe a ação de exigir contas?",
    "O plano de saúde coletivo pode ser rescindido unilateralmente pela operadora?",
    "A sentença penal condenatória faz coisa julgada no cível?",
    "O que é a cláusula de reserva de plenário?"
  ], app: [
    "Como sincronizo meus dados com outro computador?",
    "Onde coloco minha chave de API do Gemini?",
    "Como gero questões de um resumo?",
    "Onde vejo meus flashcards de hoje?",
    "Como apagar um tópico do edital?",
    "Como marco um texto em amarelo no material?",
    "O Mentor funciona no navegador do celular?",
    "Como faço backup dos meus dados?",
    "Onde ficam os meus simulados antigos?",
    "Como ver minhas estatísticas de acerto?",
    "Como mudar o tema para claro?",
    "Como importar um arquivo do Word?",
    "Onde vejo o histórico da conversa com o Mentor?",
    "Como criar um caderno novo?",
    "Como mudar a cor do grifo no caderno?",
    "Como transformar um resumo em mapa mental?",
    "Onde configuro o horário dos estudos?",
    "Como apago uma anotação do material?",
    "Como usar o modo foco para resolver questões?",
    "Como trocar de concurso no aplicativo?",
    "Onde fica o cronômetro do estudo?",
    "Como imprimo um resumo do caderno?",
    "Como adiciono um artigo na Lei Seca?",
    "Onde vejo as revisões programadas?",
    "Como restaurar meus dados de um backup?",
    "Como exportar meu caderno?",
    "O que acontece com meus dados se eu trocar de aparelho?",
    "Como ativar a sincronização com a nuvem?",
    "Onde mudo o meu plano de estudos?",
    "Como gerar flashcards a partir de um material?"
  ] },
};

for (const [nome, c] of Object.entries(CONJUNTOS)) {
  const comGuia = c.direito.filter((q) => buscarNoGuia(q).length);
  const tidaApp = c.direito.filter((q) => perguntaSobreApp(q));
  const app = c.app.filter((q) => buscarNoGuia(q).length);
  t(`${nome}: nenhuma pergunta de direito puxa o guia (0/${c.direito.length})`, comGuia.length === 0, comGuia.join(" | "));
  t(`${nome}: nenhuma pergunta de direito é tida como sobre o app`, tidaApp.length === 0, tidaApp.join(" | "));
  t(`${nome}: app com guia ≥ ${c.piso}/${c.app.length}`, app.length >= c.piso, `${app.length}/${c.app.length}`);
  console.log(`  ${nome}: direito ${comGuia.length}/${c.direito.length} (tida como app ${tidaApp.length}) · app ${app.length}/${c.app.length}`);
}

// Casos que motivaram cada decisão (regressões pontuais).
t("D-65b: «exportar mercadorias» não é pergunta sobre o app", !perguntaSobreApp("Quais tributos incidem quando a empresa vai exportar mercadorias?"));
t("D-65b: «exportar meus flashcards» é pergunta sobre o app", perguntaSobreApp("Como exportar meus flashcards?"));
t("D-65b: «revisão criminal» não é pergunta sobre o app", !perguntaSobreApp("Cabe revisão criminal depois da morte do condenado?"));
t("D-65b: «minhas revisões» é pergunta sobre o app", perguntaSobreApp("Onde vejo minhas revisões atrasadas?"));
t("D-65b: «plano de saúde» não é pergunta sobre o app", !perguntaSobreApp("O plano de saúde pode negar cobertura de tratamento fora do rol da ANS?"));
t("D-65b: «plano de estudos» é pergunta sobre o app", perguntaSobreApp("Onde vejo meu plano de estudos da semana?"));
t("D-65b: «banca… questão… concurso» sem guia", !buscarNoGuia("A banca examinadora pode anular questão de concurso após o resultado?").length);
t("D-65e: «… mesmo valor dos originais» sem guia", !buscarNoGuia("Quais documentos digitalizados têm o mesmo valor dos originais?").length);
t("D-65f: «cópia digitalizada… original…» sem guia (3 de 7 termos)", !buscarNoGuia("A cópia digitalizada da procuração substitui o original no processo eletrônico?").length);
t("D-65g: «celular» não é termo de app", !perguntaSobreApp("Os dados digitais extraídos do celular do investigado exigem autorização judicial?"));
t("D-65g: empate (3 de 6 termos) não basta: «citação por edital…» sem guia", !buscarNoGuia("A citação por edital exige o esgotamento das tentativas de localização do réu?").length);
// Regressão da LISTA de genéricas (escolhida para exercitar a entrada «banca», fora dos conjuntos de validação): com a
// regra estrutural, o caso «banca… questão… concurso» é barrado mesmo sem a entrada; esta pergunta curta, não.
t("D-65b: «A banca pode corrigir a prova discursiva de novo?» sem guia", !buscarNoGuia("A banca pode corrigir a prova discursiva de novo?").length);
t("app: «Como imprimir um resumo?» acha o guia", buscarNoGuia("Como imprimir um resumo?").length > 0);

console.log(`${ok} OK / ${falhas} falha(s)`);
if (falhas) process.exit(1);
