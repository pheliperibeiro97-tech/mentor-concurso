// Teste de src/arquivos-locais.js: o PDF original vinculado vale POR APARELHO.
// Reproduz o caso real: material vinculado em E:\felip\... (máquina A), lido no OneDrive da máquina B,
// e a máquina A continuando a achar o arquivo dela. Uso: node dev/teste-arquivos-locais.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));

// localStorage falso, um por «aparelho».
function aparelho() {
  const m = new Map();
  globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  return m;
}
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const A = pathToFileURL(resolve(aqui, "..", "src/arquivos-locais.js")).href;
const L = await import(A);

const REF = "E:\\felip\\Documents\\CURSINHO_COMPLETO\\Direito Penal\\Direito Penal - Aula 07 - Teoria do Crime- Ilicitude.pdf";
const doc = { id: "d1", titulo: "Aula 07", caminhoOriginal: REF };
const doc2 = { id: "d2", titulo: "Aula 08", caminhoOriginal: "E:\\felip\\Documents\\CURSINHO_COMPLETO\\Direito Penal\\Aula 08.pdf" };
const doc3 = { id: "d3", titulo: "Outra", caminhoOriginal: "E:\\felip\\Documents\\CURSINHO_COMPLETO\\Direito Civil\\Igual.pdf" };

// Disco falso: conjunto de arquivos que existem.
function disco(arquivos) {
  const set = new Set(arquivos.map((a) => a.toLowerCase()));
  return {
    existem: async (cs) => cs.map((c) => set.has(c.toLowerCase())),
    listar: async (pasta) => arquivos.filter((a) => a.toLowerCase().startsWith(pasta.toLowerCase())).map((caminho) => ({ caminho, tamanho: 1 })),
  };
}
const OD = "C:\\Users\\User\\OneDrive - TJSP";

// 1. Caminhos candidatos: do mais completo ao só o nome, sob a pasta do aparelho.
{
  const c = L.candidatosPorRaiz(REF, OD + "\\CURSINHO_COMPLETO");
  ok(c.includes(OD + "\\CURSINHO_COMPLETO\\Direito Penal\\Direito Penal - Aula 07 - Teoria do Crime- Ilicitude.pdf"), "candidato por pasta final: " + JSON.stringify(c.slice(-3)));
  ok(c[c.length - 1] === OD + "\\CURSINHO_COMPLETO\\Direito Penal - Aula 07 - Teoria do Crime- Ilicitude.pdf", "último candidato = só o nome");
  ok(!c.some((x) => /E:/.test(x)), "a letra do disco não entra");
  const mac = L.candidatosPorRaiz("/Users/ana/Docs/CURSO/Penal/a.pdf", "/Volumes/X/CURSO/");
  ok(mac.includes("/Volumes/X/CURSO/Penal/a.pdf"), "separador do macOS preservado");
}

// 2. Máquina B (OneDrive): sem pasta indicada não acha; com a pasta (qualquer ancestral) acha, e guarda.
{
  aparelho();
  L.definirBackend(disco([OD + "\\CURSINHO_COMPLETO\\Direito Penal\\Direito Penal - Aula 07 - Teoria do Crime- Ilicitude.pdf"]));
  ok((await L.resolver(doc)) === null, "sem pasta indicada, não acha");
  L.adicionarRaiz(OD + "\\CURSINHO_COMPLETO");
  const r = await L.resolver(doc);
  ok(r && r.via === "pasta" && r.caminho.startsWith(OD), "com a pasta, acha: " + JSON.stringify(r));
  ok(L.achadoLocal("d1") === r.caminho, "o achado fica guardado neste aparelho");
  L.removerRaiz(OD + "\\CURSINHO_COMPLETO");
  L.adicionarRaiz(OD); // pasta-mãe também serve (CURSINHO_COMPLETO entra no caminho refeito)
  L.gravarAchado("d1", null);
  const r2 = await L.resolver(doc);
  ok(r2 && r2.caminho.includes("CURSINHO_COMPLETO"), "pasta-mãe também acha: " + JSON.stringify(r2));
}

// 3. Máquina A: o caminho de referência existe; o aparelho B não interfere (estado separado).
{
  aparelho();
  L.definirBackend(disco([REF]));
  const r = await L.resolver(doc);
  ok(r && r.via === "referencia" && r.caminho === REF, "na máquina de origem a referência vale");
}

// 4. Arquivo escolhido à mão vale só aqui e é preferido; se sumir, cai para o resto e esquece.
{
  aparelho();
  const manual = "C:\\Outro\\lugar\\x.pdf";
  L.definirBackend(disco([manual, REF]));
  L.gravarAchado("d1", manual);
  ok((await L.resolver(doc)).caminho === manual, "o achado local vem antes da referência");
  L.definirBackend(disco([REF]));
  const r = await L.resolver(doc);
  ok(r.caminho === REF && L.achadoLocal("d1") === null, "achado que sumiu é esquecido e a referência volta");
}

// 5. Situação em lote e «Reencontrar» (por nome, em outra estrutura de pastas).
{
  aparelho();
  const arq = [
    OD + "\\Materiais\\Penal\\Direito Penal - Aula 07 - Teoria do Crime- Ilicitude.pdf", // outra estrutura
    OD + "\\Materiais\\Civil\\Igual.pdf",
    OD + "\\Materiais\\Empresarial\\Igual.pdf", // mesmo nome em duas pastas: ambíguo
  ];
  L.definirBackend(disco(arq));
  L.adicionarRaiz(OD + "\\Materiais");
  const antes = await L.situacao([doc, doc2, doc3]);
  ok(antes.total === 3 && antes.achados === 0 && antes.faltam.length === 3, "antes de reencontrar nada está achado: " + JSON.stringify(antes));
  const rr = await L.reencontrar([doc, doc2, doc3]);
  ok(rr.achados === 1, "achou 1 por nome: " + JSON.stringify({ a: rr.achados }));
  ok(rr.ambiguos.length === 1 && rr.ambiguos[0].id === "d3", "mesmo nome em duas pastas = ambíguo (não escolhe)");
  ok(rr.faltam.length === 1 && rr.faltam[0].id === "d2", "o que não existe fica como pendente");
  const depois = await L.situacao([doc, doc2, doc3]);
  ok(depois.achados === 1 && depois.faltam.length === 2, "depois: 1 achado, 2 pendentes");
  // desempate: o arquivo cuja pasta final coincide com a referência vence
  const doc4 = { id: "d4", titulo: "Igual civil", caminhoOriginal: "E:\\x\\Direito Civil\\Igual.pdf" };
  L.definirBackend(disco([OD + "\\Materiais\\2024\\Direito Civil\\Igual.pdf", OD + "\\Materiais\\2024\\Empresarial\\Igual.pdf"]));
  const r4 = await L.reencontrar([doc4]);
  ok(r4.achados === 1 && L.achadoLocal("d4").includes("Direito Civil"), "mesmo nome: vence a pasta final igual à da referência");
}

// 6. Sem pasta indicada, reencontrar avisa em vez de varrer.
{
  aparelho();
  L.definirBackend(disco([]));
  const r = await L.reencontrar([doc]);
  ok(r.semPasta === true && r.achados === 0, "sem pasta: avisa");
}

// 7. Nome com acento em formas Unicode diferentes (NFC × NFD) e caixa diferente casam.
{
  aparelho();
  const nfd = "Formação Humanística - Aula 07.pdf".normalize("NFD");
  L.definirBackend(disco([OD + "\\M\\" + nfd]));
  L.adicionarRaiz(OD + "\\M");
  const d = { id: "d9", titulo: "FH", caminhoOriginal: "E:\\x\\formação humanística - aula 07.pdf".normalize("NFC") };
  const r = await L.reencontrar([d]);
  ok(r.achados === 1, "acento NFC/NFD e caixa não impedem o casamento");
}

if (erros.length) { console.error("FALHAS:\n - " + erros.join("\n - ")); process.exit(1); }
console.log("teste-arquivos-locais: todos os casos passaram");
