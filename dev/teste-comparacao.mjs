// Teste da comparação aula × material (src/comparacao.js): referências CONFERIDAS.
// Uso: node dev/teste-comparacao.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const C = await import(pathToFileURL(resolve(aqui, "..", "src/comparacao.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };

// Texto da aula com tempos
const txt = C.aulaParaPrompt([{ t: 5, texto: "Abertura." }, { t: 95, texto: "Prazo de noventa dias." }]);
ok(txt === "[0:05] Abertura.\n[1:35] Prazo de noventa dias.", "aula para o prompt: um trecho por linha, com [m:ss]: " + JSON.stringify(txt));
ok(C.aulaParaPrompt([{ t: 0, texto: "x".repeat(50) }, { t: 90, texto: "y".repeat(50) }], 70).split("\n").length === 1, "corta no limite sem partir linha");

// Escolha das páginas: soma de posição entre as buscas
const pags = C.escolherPaginas([
  [{ fonteId: "d1", pagina: 10 }, { fonteId: "d1", pagina: 11 }],
  [{ fonteId: "d1", pagina: 11 }, { fonteId: "d2", pagina: 3 }],
  [{ fonteId: "d1", pagina: 11 }],
], 2);
ok(pags.length === 2 && pags[0].fonteId === "d1" && pags[0].pagina === 11 && pags[1].pagina === 10, "páginas que aparecem mais e mais no alto vêm primeiro: " + JSON.stringify(pags));
const rot = C.rotularPaginas([{ fonteId: "d1", pagina: 11, titulo: "Apostila" }, { fonteId: "d2", pagina: 3, titulo: "Resumo" }]);
ok(rot.M1.pagina === 11 && rot.M2.fonteId === "d2", "rótulos M1, M2…");

// Tempo citado → trecho real
const tempos = [0, 90, 180, 270];
ok(C.casarTempo("01:35", tempos) === 90 && C.casarTempo("[3:00]", tempos) === 180 && C.casarTempo("59:00", tempos) === null && C.casarTempo("abc", tempos) === null, "tempo citado casa com o trecho real mais próximo; longe demais ou inválido: nada");

// Validação: só fica o que tem referência conferida
const resp = {
  emComum: [
    { ponto: "Anterioridade nonagesimal: 90 dias.", aula: ["01:35"], material: ["M1"] },
    { ponto: "Sem página válida.", aula: ["01:35"], material: ["M9"] },
  ],
  soNaAula: [
    { ponto: "Dica: isso cai muito.", aula: ["3:05"], tipo: "dica" },
    { ponto: "Sem tempo nenhum.", aula: [] },
    { ponto: "Tempo inventado.", aula: ["45:00"] },
  ],
  soNoMaterial: [{ ponto: "Exceções do art. 150, § 1º.", material: ["M2", "M2"] }, { ponto: "Rótulo solto", material: "ver M1" }],
  divergencias: [
    { ponto: "Prazo do IPI.", aula: ["4:30"], material: ["M1"], professor: "Disse que o IPI segue a noventena.", materialDiz: "Diz que o IPI é exceção.", observacao: "Talvez erro de transcrição." },
    { ponto: "Só um lado.", aula: ["4:30"] },
  ],
  extra: [{ ponto: "grupo desconhecido" }],
};
const v = C.validarComparacao(resp, { temposValidos: tempos, rotulos: rot });
ok(v.emComum.length === 1 && v.emComum[0].aula[0] === 90 && v.emComum[0].material[0].rotulo === "M1", "em comum: precisa de tempo E página válidos");
ok(v.soNaAula.length === 1 && v.soNaAula[0].tipo === "dica" && v.soNaAula[0].material.length === 0, "só na aula: precisa de tempo; tempo inventado sai");
ok(v.soNoMaterial.length === 2 && v.soNoMaterial[0].material.length === 1 && v.soNoMaterial[1].material[0].rotulo === "M1", "só no material: precisa de página; repetida conta uma vez; acha o rótulo no texto");
ok(v.divergencias.length === 1 && v.divergencias[0].professor && v.divergencias[0].materialDiz && v.divergencias[0].observacao === "Talvez erro de transcrição.", "divergência: as duas versões e a observação (inferência)");
ok(v.descartados === 4, "conta os descartados (grupo desconhecido nem é lido): " + v.descartados);
ok(C.totalItens(v) === 5, "total de itens conferidos");
ok(C.totalItens(C.validarComparacao(null)) === 0 && C.totalItens(C.validarComparacao("lixo")) === 0, "resposta estranha: nada");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: comparação aula × material (referências conferidas, origem separada)");
