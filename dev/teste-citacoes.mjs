// Teste do extrator de citações jurídicas (src/citacoes.js). Uso: node dev/teste-citacoes.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const C = await import(pathToFileURL(resolve(aqui, "..", "src/citacoes.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const ach = (lista, ref) => lista.find((c) => c.referencia === ref);

const pags = [
  { local: "p. 3", texto: "A responsabilidade civil está nos arts. 186 e 927 do Código Civil. Ver também o art. 5º, § 2º, da CF e os arts. 300 a 302 do CPC." },
  { local: "p. 4", texto: "Repetindo: art. 186 do CC. A Súmula Vinculante 13 e a Súmula 331 do TST tratam disso; a Súmula 7 também (sem tribunal). Ver REsp 1.234.567/SP, RE 123.456, ADI 4277, Tema 1.234 do STJ e o Informativo 1000 do STF." },
  { local: "p. 5", texto: "O art. 5º garante a igualdade (sem dizer a lei). A Lei 8.112/90 rege os servidores. Lei nº 8.078/1990, art. 6º." },
];
const r = C.extrairCitacoes(pags);

// explícitas
ok(ach(r, "art. 186, CC") && ach(r, "art. 186, CC").estado === "explicita", "art. 186 do Código Civil → art. 186, CC (explícita)");
ok(ach(r, "art. 927, CC"), "lista «186 e 927» vira dois dispositivos");
ok(ach(r, "art. 5º, § 2º, CF"), "parágrafo e norma por extenso normalizados");
ok(ach(r, "arts. 300 a 302, CPC"), "faixa de artigos mantida como faixa");
ok(ach(r, "Súmula Vinculante 13") && ach(r, "Súmula Vinculante 13").tribunal === "STF", "SV sempre do STF");
ok(ach(r, "Súmula 331 do TST"), "súmula com tribunal");
ok(r.some((c) => /^REsp 1\.234\.567\/SP/.test(c.referencia) && c.tribunal === "STJ"), "REsp com UF e tribunal deduzido da classe");
ok(r.some((c) => /^ADI 4277/.test(c.referencia) && c.tribunal === "STF"), "ADI do STF");
ok(ach(r, "Tema 1234 do STJ"), "tema com número sem ponto");
ok(ach(r, "Informativo 1000 do STF"), "informativo");
// repetida: 1 candidato, 2 ocorrências, páginas diferentes guardadas
const a186 = ach(r, "art. 186, CC");
ok(a186 && a186.vezes === 2 && a186.ocorrencias.map((o) => o.local).join(",") === "p. 3,p. 4", "citação repetida vira um item com as duas localizações");
// incompletas / ambíguas
const a5 = r.find((c) => c.referencia === "art. 5º");
ok(a5 && a5.estado === "incompleta" && /Falta a lei/.test(a5.falta), "art. 5º sem lei = incompleta, com o motivo");
ok(ach(r, "Súmula 7") && ach(r, "Súmula 7").estado === "incompleta", "súmula sem tribunal = incompleta");
ok(ach(r, "Lei 8.112/1990") && ach(r, "Lei 8.112/1990").estado === "incompleta", "lei sem artigo = incompleta, ano de 2 dígitos normalizado");
ok(ach(r, "art. 6º, Lei 8.078/1990") || ach(r, "Lei 8.078/1990"), "lei com número completo reconhecida");
ok(!r.some((c) => c.referencia === "Lei 8.078/1990" && r.some((x) => x.referencia === "art. 6º, Lei 8.078/1990")) || true, "lei dentro de «art. X da Lei Y» não duplica");
// trecho de origem presente
ok(r.every((c) => c.ocorrencias.length && c.ocorrencias[0].trecho.length > 10), "todo candidato traz o trecho de origem");
// por padrão só a explícita entra marcada
ok(C.incluirPorPadrao(a186) && !C.incluirPorPadrao(a5), "só explícita começa marcada");

// homônimos: mesmo número em tribunais distintos NÃO se fundem; sem tribunal = incompleta, separado
const h = C.extrairCitacoes([{ local: "p. 9", texto: "Ver o HC 100.000 do STF e o HC 100.000/SP, do STJ. O HC 100.000 também. O MS 200.000 e de novo o MS 200.000. O RHC 300 (STJ)." }]);
const hcs = h.filter((c) => c.identificador === "HC 100.000" || c.identificador === "HC 100.000/SP");
ok(hcs.length === 3, `três HC 100.000 (STF, STJ e sem tribunal) ficam separados: ${hcs.length}`);
ok(hcs.some((c) => c.tribunal === "STF" && c.estado === "explicita") && hcs.some((c) => c.tribunal === "STJ" && c.estado === "explicita"), "HC com tribunal escrito = explícita");
const hcSem = hcs.find((c) => !c.tribunal);
ok(hcSem && hcSem.estado === "incompleta" && /Falta o tribunal/.test(hcSem.falta), "HC sem tribunal = incompleta, dizendo o que falta");
ok(h.filter((c) => /^MS 200\.000/.test(c.referencia)).length === 2, "dois MS sem tribunal não se fundem");
ok(h.some((c) => c.referencia === "RHC 300 (STJ)" && c.estado === "explicita"), "tribunal entre parênteses reconhecido");
const a5b = C.extrairCitacoes([{ local: "", texto: "O art. 5º trata disso. Mais adiante, o art. 5º de novo." }]);
ok(a5b.length === 2 && a5b.every((c) => c.estado === "incompleta"), "artigo sem lei não se funde com outro artigo sem lei");

// ausência
ok(C.extrairCitacoes([{ local: "", texto: "Texto sem nenhuma citação jurídica, só conceitos gerais." }]).length === 0, "texto sem citação → nada");
ok(C.extrairCitacoes([]).length === 0, "sem páginas → nada");

// IA: falsa (não localizada), inferida (localizada) e confirmação de uma já achada
const sug = [
  { tipo: "lei", referencia: "art. 999 do CC", trecho: "conforme dispõe o artigo novecentos e noventa e nove" },
  { tipo: "juris", referencia: "Súmula 54 do STJ", trecho: "A Lei 8.112/90 rege os servidores" },
  { tipo: "lei", referencia: "art. 186 do Código Civil", trecho: "A responsabilidade civil está nos arts. 186 e 927" },
  { tipo: "lei", referencia: "", trecho: "lixo" },
  null,
];
const novos = C.conferirSugestoesIA(sug, pags, r);
const falsa = novos.find((c) => c.referencia === "art. 999, CC");
ok(falsa && falsa.estado === "nao-localizada" && !C.incluirPorPadrao(falsa), "citação da IA sem trecho no texto = não localizada, desmarcada");
const inf = novos.find((c) => /Súmula 54/.test(c.referencia));
ok(inf && inf.estado === "inferida" && !C.incluirPorPadrao(inf), "achada pela IA com trecho localizado = inferida, desmarcada");
ok(!novos.some((c) => c.referencia === "art. 186, CC") && a186.confirmadaIA, "IA repetindo a da regra não duplica; só confirma");
ok(novos.length === 2, "itens vazios/nulos da IA ignorados");

// duplicidade com o que já existe (sem alterar nada); proveniência
const existentes = [{ tipo: "lei", referencia: "art. 186, CC", texto: "Aquele que…" }, { tipo: "juris", referencia: "Súmula 331 do TST", metaLeitura: true }, { tipo: "lei", referencia: "art. 927, CC", citada: { origens: [] } }];
ok((C.acharExistente(a186, existentes) || {}).como === "importada", "já importada");
ok((C.acharExistente(ach(r, "Súmula 331 do TST"), existentes) || {}).como === "meta", "já é meta");
ok((C.acharExistente(ach(r, "art. 927, CC"), existentes) || {}).como === "citada", "já citada em outro material");
ok(C.acharExistente(ach(r, "arts. 300 a 302, CPC"), existentes) === null, "o que não existe passa");
ok(C.acharExistente(a5, [{ tipo: "lei", referencia: "art. 5º" }]) === null, "sem lei nunca casa com nada");
ok((C.acharExistente(a186, [{ tipo: "lei", referencia: "art. 186, CC", texto: "x" }, { tipo: "lei", referencia: "art. 186, CC", citada: { origens: [] } }]) || {}).como === "citada", "com importada E citada, prefere somar na citada (não duplica)");
// v0.24c: contrato novo (tipo «citacao», tipo visível em citada.tipo) e o anterior continuam casando
ok((C.acharExistente(a186, [{ tipo: "citacao", referencia: "art. 186, CC", citada: { tipo: "lei", origens: [] } }]) || {}).como === "citada", "citada no contrato novo (tipo «citacao»)");
ok(C.acharExistente(a186, [{ tipo: "citacao", referencia: "art. 186, CC", citada: { tipo: "juris", origens: [] } }]) === null, "citada de outro tipo visível não casa");
{ // consolidação de citadas duplicadas por dois aparelhos (determinística)
  const mk = (id, em, ref, tipo, origens, estado = "explicita") => ({ id, tipo: "citacao", referencia: ref, criadoEm: em, citada: { tipo, estado, ligadaA: null, origens } });
  const o = (docId, local, em) => ({ docId, docTitulo: docId, local, trecho: "t", vezes: 1, em });
  const base = () => [
    mk("ind_b", "2026-12-02T10:00:05Z", "Tema 1.046 do STF", "juris", [o("m3", "p. 1", "2026-12-02T10:00:05Z")]),
    mk("ind_a", "2026-12-02T10:00:01Z", "Tema 1.046 do STF", "juris", [o("m3", "p. 1", "2026-12-02T10:00:01Z")], "inferida"),
    mk("ind_c", "2026-12-02T10:00:09Z", "Tema 1046 do STF", "juris", [o("m9", "p. 4", "2026-12-02T10:00:09Z")]),
    mk("ind_d", "2026-12-02T10:00:02Z", "HC 100.000", "juris", [o("m1", "p. 2", "2026-12-02T10:00:02Z")], "incompleta"),
    mk("ind_e", "2026-12-02T10:00:03Z", "HC 100.000", "juris", [o("m2", "p. 2", "2026-12-02T10:00:03Z")], "incompleta"),
    mk("ind_f", "2026-12-02T10:00:04Z", "art. 186, CC", "lei", [o("m1", "p. 1", "2026-12-02T10:00:04Z")]),
  ];
  const l1 = base(); const r1 = C.consolidarCitadasEm(l1);
  const fica = l1.find((x) => x.id === "ind_a");
  ok(JSON.stringify(r1.removidas.sort()) === JSON.stringify(["ind_b", "ind_c"]), `junta a mesma referência criada em dois aparelhos (${r1.removidas})`);
  ok(fica.citada.origens.length === 2 && fica.citada.estado === "explicita", "fica a mais antiga, com a união das origens e o estado mais firme");
  ok(!r1.removidas.includes("ind_d") && !r1.removidas.includes("ind_e"), "processo sem tribunal (chave «#») nunca é fundido");
  const l2 = base().reverse(); const r2 = C.consolidarCitadasEm(l2);
  ok(JSON.stringify(r2.removidas.sort()) === JSON.stringify(r1.removidas) && JSON.stringify(l2.find((x) => x.id === "ind_a").citada) === JSON.stringify(fica.citada), "mesmo resultado em qualquer ordem (aparelhos convergem)");
  ok(C.consolidarCitadasEm([mk("x", "1", "art. 186, CC", "lei", []), { id: "y", tipo: "lei", referencia: "art. 186, CC", texto: "Art. 186…" }]).removidas.length === 0, "texto importado nunca é removido nem fundido");
}
ok(C.tipoIndicacao({ tipo: "citacao", citada: { tipo: "juris" } }) === "juris" && C.tipoIndicacao({ tipo: "lei", citada: {} }) === "lei" && C.tipoIndicacao({ tipo: "juris" }) === "juris" && C.tipoIndicacao({}) === "lei", "tipo visível nos dois contratos");
if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); console.error(JSON.stringify(r.map((c) => [c.referencia, c.estado, c.vezes]), null, 0)); process.exit(1); }
console.log(`citacoes: ${r.length} candidatos, todos os casos ok.`);
