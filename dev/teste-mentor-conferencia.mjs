// Teste da conferência da análise do Mentor (src/mentor-conferencia.js): o app corta da
// resposta da IA a consequência que os dados não trazem (lembrete que vira «para não perder a
// prova») e a relevância que o panorama não tem («tópico de alta relevância»), e registra cada
// corte. As frases dos casos 1 e 2 são as do teste real com o Gemini em 09/12/2026.
// Uso: node dev/teste-mentor-conferencia.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const C = await import(pathToFileURL(resolve(aqui, "..", "src/mentor-conferencia.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const SEM_PROVA = { prova: null, topicosPrioritarios: [], leiSeca: { pqNaoTreinadaEx: [] } };
const COM_PROVA = { prova: { data: "2027-01-20", diasRestantes: 42 }, topicosPrioritarios: ["Recursos"], leiSeca: { pqNaoTreinadaEx: ["art. 5º, LXIX, CF"] } };
const um = (txt, pano = SEM_PROVA) => { const cortes = []; return { t: C.conferirTexto(txt, C.contextoConferencia(pano), cortes, "teste"), cortes }; };

// 1. Lembrete que virou consequência (frase real).
let r = um("Você anotou para hoje (09/12) o lembrete: Pagar inscrição do concurso; garanta a quitação para não perder a prova.");
ok(r.t === "Você anotou para hoje (09/12) o lembrete: Pagar inscrição do concurso.", "lembrete fica como está, sem a consequência: " + r.t);
ok(r.cortes.length === 1 && r.cortes[0].motivo === "consequência que os seus dados não trazem", "corte registrado com o motivo");
r = um("Pague a inscrição hoje para não perder a vaga.");
ok(r.t === "Pague a inscrição hoje.", "oração da consequência sai: " + r.t);
r = um("Faça a inscrição, sob pena de eliminação do certame.");
ok(r.t === "Faça a inscrição.", "«sob pena de eliminação» sai: " + r.t);
r = um("Não perca o ritmo de estudos.");
ok(r.t === "Não perca o ritmo de estudos." && !r.cortes.length, "«perder o ritmo» não é consequência de prova");
r = um("Pagar inscrição até 09/12 para não perder a prova.", COM_PROVA);
ok(r.t === "Pagar inscrição até 09/12.", "mesmo com data de prova, a consequência não está nos dados: " + r.t);

// 2. Relevância sem dado (frase real).
r = um("Tópico de alta relevância com 83 questões e apenas 60% de aproveitamento");
ok(r.t === "Tópico com 83 questões e apenas 60% de aproveitamento", "«de alta relevância» sai: " + r.t);
ok(r.cortes[0] && r.cortes[0].motivo === "relevância que não está nos seus dados", "corte de relevância registrado");
r = um("Controle de constitucionalidade, tópico de alta relevância, caiu para 55%.");
ok(r.t === "Controle de constitucionalidade caiu para 55%.", "aposto sai com as duas vírgulas: " + r.t);
r = um("Recursos é muito cobrado em provas e está fraco.");
ok(r.t === "Recursos está fraco.", "predicado sai: " + r.t);
r = um("Controle, que mais cai na prova, está com 60%.");
ok(r.t === "Controle está com 60%.", "«que mais cai na prova» sai: " + r.t);
r = um("Recursos é muito cobrado.");
ok(r.t === "" && r.cortes.length === 1, "frase que só dizia a relevância sai inteira");
// Com o dado no panorama, fica.
r = um("Recursos é muito cobrado em provas e está fraco.", COM_PROVA);
ok(r.t === "Recursos é muito cobrado em provas e está fraco." && !r.cortes.length, "tópico em topicosPrioritarios: a relevância fica");
r = um("O art. 5º, LXIX, CF é de alta incidência e não foi treinado.", COM_PROVA);
ok(!r.cortes.length, "dispositivo de alta incidência da Lei Seca: fica");
r = um("Direitos fundamentais é de alta relevância.", COM_PROVA);
ok(r.cortes.length === 1, "outro tópico, sem o dado: sai mesmo com prioritários no panorama");

// 3. Prova sem data.
r = um("Faltam 40 dias para a prova. Siga firme.");
ok(r.t === "Siga firme." && r.cortes[0].motivo === "data da prova que não está cadastrada", "sem prova: «faltam 40 dias» sai: " + r.t);
r = um("Faltam 40 dias para a prova. Siga firme.", COM_PROVA);
ok(r.t === "Faltam 40 dias para a prova. Siga firme.", "com prova: fica");

// 4. Plano inteiro: todos os campos, e a conferência registrada.
const plano = {
  analise: "Controle de constitucionalidade, tópico de alta relevância, caiu. Siga firme.",
  atencao: ["Você anotou para hoje (09/12) o lembrete: Pagar inscrição do concurso; garanta a quitação para não perder a prova.", "Recursos é muito cobrado."],
  melhorar: ["Alternar teoria e questões."],
  prioridades: [{ titulo: "Zerar revisões", motivo: "Controle, que mais cai na prova, com 60%" }],
  acoes: { missoes: [{ titulo: "Teoria", porque: "Tema de alta incidência e com 55% de acerto." }], metas: null },
};
const p = C.conferirPlano(plano, SEM_PROVA);
ok(p.analise === "Controle de constitucionalidade caiu. Siga firme.", "análise: " + p.analise);
ok(p.atencao.length === 1 && p.atencao[0].endsWith("Pagar inscrição do concurso."), "atenção: a frase vazia sai da lista");
ok(p.prioridades[0].motivo === "Controle com 60%", "prioridade: " + p.prioridades[0].motivo);
ok(p.acoes.missoes[0].porque === "Tema com 55% de acerto.", "porquê da tarefa: " + p.acoes.missoes[0].porque);
ok(p.conferencia && p.conferencia.cortes.length === 5, "5 cortes registrados: " + (p.conferencia && p.conferencia.cortes.length));
ok(p.conferencia.cortes.every((c) => c.antes && c.motivo && "depois" in c), "cada corte tem antes, depois e motivo");
ok(!C.conferirPlano({ analise: "Tudo certo.", atencao: [], melhorar: [], prioridades: [], acoes: {} }, SEM_PROVA).conferencia, "sem corte: sem registro");
ok(plano.analise.includes("alta relevância"), "não altera o plano original");
// Item trocado por «Pedir outra».
const it = C.conferirItem("missoes", { titulo: "x", porque: "Pague hoje para não perder a prova." }, SEM_PROVA);
ok(it.item.porque === "Pague hoje." && it.cortes.length === 1, "pedir outra: o porquê também é conferido");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-mentor-conferencia: tudo ok");
