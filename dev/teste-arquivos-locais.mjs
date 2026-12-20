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
    listar: async (pasta) => ({ itens: arquivos.filter((a) => a.toLowerCase().startsWith(pasta.toLowerCase())).map((caminho) => ({ caminho, tamanho: 1 })), truncado: false }),
    chamadas: 0,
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

// 4. Achado das pastas que sumiu é esquecido; arquivo escolhido à mão NÃO (o disco pode só estar desligado).
{
  aparelho();
  const manual = "C:\\Outro\\lugar\\x.pdf";
  L.definirBackend(disco([manual, REF]));
  L.gravarAchado("d1", manual, "manual");
  ok((await L.resolver(doc)).caminho === manual, "o achado local vem antes da referência");
  L.definirBackend(disco([REF]));
  const r = await L.resolver(doc);
  ok(r.caminho === REF && L.achadoLocal("d1") === manual, "vínculo manual que sumiu NÃO é esquecido (cai para a referência sem apagar)");
  L.definirBackend(disco([]));
  ok((await L.resolver(doc)) === null && L.achadoLocal("d1") === manual && L.achadoManual("d1"), "sem nenhum arquivo: manual continua guardado para quando o disco voltar");
  aparelho();
  L.definirBackend(disco([manual, REF]));
  L.gravarAchado("d1", manual, "pasta");
  L.definirBackend(disco([REF]));
  await L.resolver(doc);
  ok(L.achadoLocal("d1") === null, "achado vindo das pastas que sumiu é esquecido");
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
  ok(r.achados === 1 || !!L.achadoLocal("d9"), "acento NFC/NFD e caixa não impedem o casamento (agora já pelo caminho refeito: M1)");
}

// 8. Auditoria B1: nome igual, materiais diferentes. O PDF do Civil não pode ir para o Penal.
{
  aparelho();
  const penal = { id: "p", titulo: "Penal", caminhoOriginal: "E:\\x\\Penal\\Aula 01.pdf" };
  const civil = { id: "c", titulo: "Civil", caminhoOriginal: "E:\\x\\Civil\\Aula 01.pdf" };
  L.definirBackend(disco(["C:\\Mat\\Civil\\Aula 01.pdf"]));
  L.adicionarRaiz("C:\\Mat");
  ok((await L.resolver(penal, [penal, civil])) === null, "B1: resolver não leva o PDF do Civil para o Penal");
  const r = await L.reencontrar([penal, civil]);
  ok(L.achadoLocal("c") && !L.achadoLocal("p"), "B1: o arquivo vai para o Civil (pasta final igual) e o Penal fica sem: " + JSON.stringify({ a: r.achados, p: L.achadoLocal("p"), c: L.achadoLocal("c") }));
  ok(r.faltam.some((x) => x.id === "p") || r.ambiguos.some((x) => x.id === "p"), "B1: o Penal aparece como pendente");
  // só o nome, SEM pasta em comum, e nome repetido entre materiais: não casa
  aparelho();
  const a1 = { id: "a1", titulo: "A", caminhoOriginal: "E:\\x\\Direito Penal\\Aula 01.pdf" };
  const a2 = { id: "a2", titulo: "B", caminhoOriginal: "E:\\y\\Processo\\Aula 01.pdf" };
  L.definirBackend(disco(["C:\\Mat\\Outros\\Aula 01.pdf"]));
  L.adicionarRaiz("C:\\Mat");
  const r2 = await L.reencontrar([a1, a2]);
  ok(r2.achados === 0 && r2.ambiguos.length === 2, "B1: só o nome, repetido entre materiais, vira ambíguo: " + JSON.stringify({ a: r2.achados, amb: r2.ambiguos.length }));
  // nome único no acervo, pasta plana: casa (uso comum: todos os PDFs numa pasta só)
  aparelho();
  const u = { id: "u", titulo: "U", caminhoOriginal: "E:\\antiga\\Aula única 77.pdf" };
  L.definirBackend(disco(["C:\\Plana\\Aula única 77.pdf"]));
  L.adicionarRaiz("C:\\Plana");
  ok((await L.resolver(u)) === null, "sem a lista de materiais, o nome sozinho não vale");
  ok((await L.resolver(u, [u]))?.caminho === "C:\\Plana\\Aula única 77.pdf", "pasta plana: o nome único acha pelo resolver");
}

// 9. Auditoria I1: pastas aninhadas (pasta-mãe e filha) listam o mesmo arquivo duas vezes; não é ambíguo.
{
  aparelho();
  const arq = ["C:\\OD\\Curso\\Penal\\Teoria 07.pdf"];
  const d1 = { id: "n1", titulo: "N", caminhoOriginal: "E:\\z\\Teoria 07.pdf" };
  L.definirBackend(disco(arq));
  L.adicionarRaiz("C:\\OD"); L.adicionarRaiz("C:\\OD\\Curso");
  const r = await L.reencontrar([d1]);
  ok(r.achados === 1 && r.ambiguos.length === 0, "I1: raízes aninhadas não geram falso ambíguo: " + JSON.stringify(r.ambiguos.length));
}

// 10. Auditoria I2: raiz de disco continua sendo o disco.
{
  aparelho();
  L.adicionarRaiz("E:\\");
  ok(L.raizes()[0] === "E:\\", "I2: «E:\\» não vira «E:»: " + L.raizes()[0]);
  L.adicionarRaiz("D:/");
  ok(L.raizes()[1] === "D:\\", "I2: «D:/» vira «D:\\»");
  L.adicionarRaiz("C:\\Pasta\\");
  ok(L.raizes()[2] === "C:\\Pasta", "barra final de pasta comum sai");
}

// 11. Auditoria I3/I7: pasta cortada pelo teto e pasta inacessível são avisadas.
{
  aparelho();
  const base = disco(["C:\\P\\a.pdf"]);
  L.definirBackend({ existem: base.existem, listar: async (pasta) => { if (pasta === "C:\\Cortada") return { itens: [], truncado: true }; if (pasta === "D:\\Sumiu") throw new Error("Pasta não encontrada"); return { itens: [], truncado: false }; } });
  L.adicionarRaiz("C:\\Cortada"); L.adicionarRaiz("D:\\Sumiu");
  const r = await L.reencontrar([doc]);
  ok(r.truncadas.length === 1 && r.truncadas[0] === "C:\\Cortada", "I3: pasta cortada pelo teto é informada");
  ok(r.pastasComErro.length === 1 && r.pastasComErro[0] === "D:\\Sumiu", "I7: pasta inacessível é informada");
}

// 12. Auditoria I8: 600 materiais e 5.000 PDFs. A conferência vai em lotes e a segunda consulta usa o cache.
{
  aparelho();
  const muitos = []; const arq = [];
  for (let i = 0; i < 600; i++) { const cam = `E:\\felip\\Docs\\Disc ${i % 17}\\Aula ${i}.pdf`; muitos.push({ id: "m" + i, titulo: "M" + i, caminhoOriginal: cam }); arq.push(`C:\\OD\\Disc ${i % 17}\\Aula ${i}.pdf`); }
  for (let i = 0; i < 4400; i++) arq.push(`C:\\OD\\Outros\\Arquivo ${i}.pdf`);
  const base = disco(arq); let maior = 0, chamadas = 0;
  L.definirBackend({ existem: async (cs) => { chamadas++; maior = Math.max(maior, cs.length); return base.existem(cs); }, listar: base.listar });
  L.adicionarRaiz("C:\\OD");
  const t0 = Date.now();
  const s1 = await L.situacao(muitos);
  ok(s1.total === 600 && s1.achados === 600, "I8: 600 de 600 achados pelas pastas: " + JSON.stringify({ t: s1.total, a: s1.achados }));
  ok(maior <= 300 && chamadas > 1, "I8: conferido em lotes de no máximo 300 (maior lote " + maior + ", " + chamadas + " chamadas)");
  const c1 = chamadas; await L.situacao(muitos);
  ok(chamadas === c1, "I8: a segunda consulta usa o cache");
  ok(Date.now() - t0 < 3000, "I8: tempo razoável com disco falso: " + (Date.now() - t0) + " ms");
}

// 13. M1: nome com acento em NFD no disco (macOS) e NFC na referência: o resolver acha pela pasta, sem Reencontrar.
{
  aparelho();
  const nfd = ("C:\\OD\\Formação\\Aula 07 - Filosofia.pdf").normalize("NFD");
  const d = { id: "f1", titulo: "F", caminhoOriginal: "E:\\x\\Formação\\Aula 07 - Filosofia.pdf".normalize("NFC") };
  const set = new Set([nfd]);
  L.definirBackend({ existem: async (cs) => cs.map((c) => set.has(c)), listar: async () => ({ itens: [], truncado: false }) });
  L.adicionarRaiz("C:\\OD");
  const r = await L.resolver(d, [d]);
  ok(r && r.caminho === nfd, "M1: acha o arquivo gravado em NFD a partir da referência em NFC");
}

// 14. M2: prefixos do Windows e rede.
{
  ok(L.partes("\\\\?\\C:\\Users\\a\\x.pdf").join("/") === "Users/a/x.pdf", "M2: «\\\\?\\C:\\» sai: " + L.partes("\\\\?\\C:\\Users\\a\\x.pdf").join("/"));
  ok(L.partes("\\\\?\\UNC\\srv\\share\\pasta\\x.pdf").join("/") === "srv/share/pasta/x.pdf", "M2: «\\\\?\\UNC\\» sai");
  ok(L.partes("\\\\srv\\share\\x.pdf").join("/") === "srv/share/x.pdf", "M2: UNC comum");
}

// 15. M7/I9/M5: escolher entre opções ambíguas vale como vínculo manual; «conferido aqui»; esquecer.
{
  aparelho();
  const d = { id: "z1", titulo: "Z", caminhoOriginal: "E:\\q\\Aula 5.pdf" };
  L.definirBackend(disco(["C:\\M\\A\\Aula 5.pdf", "C:\\M\\B\\Aula 5.pdf"]));
  L.adicionarRaiz("C:\\M");
  const r = await L.reencontrar([d]);
  ok(r.ambiguos.length === 1 && r.ambiguos[0].opcoes.length === 2, "M7: duas opções são devolvidas para o usuário escolher");
  ok(L.conferidoAqui("z1") === false, "I9: material sem arquivo fica marcado como «não conferido aqui»");
  L.escolherOpcao("z1", r.ambiguos[0].opcoes[1]);
  ok(L.achadoLocal("z1") === r.ambiguos[0].opcoes[1] && L.achadoManual("z1") && L.conferidoAqui("z1") === true, "M7: a escolha vira vínculo manual");
  L.definirBackend(disco([]));
  await L.resolver(d);
  ok(L.achadoManual("z1"), "M7: o vínculo escolhido não some se o disco sumir");
  L.esquecerMaterial("z1");
  ok(L.achadoLocal("z1") === null && L.conferidoAqui("z1") === undefined, "M5: apagar o material limpa a marca deste aparelho");
  L.gravarAchado("z2", "C:\\x.pdf"); L.esquecerTudo();
  ok(L.achadoLocal("z2") === null && L.raizes().length === 1, "M5: «apagar tudo» limpa os achados e mantém as pastas do aparelho");
}

if (erros.length) { console.error("FALHAS:\n - " + erros.join("\n - ")); process.exit(1); }
console.log("teste-arquivos-locais: todos os casos passaram");
