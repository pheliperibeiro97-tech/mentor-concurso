// Teste das âncoras de anotação (src/ancoras.js).
// Uso: node dev/teste-ancoras.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const A = await import(pathToFileURL(resolve(aqui, "..", "src/ancoras.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };

const pag = "Art. 1.009. Da sentença cabe apelação. O prazo para interpor a apelação é de quinze dias úteis, contados da intimação.";
const i = pag.indexOf("quinze dias úteis");
const anc = A.criarAncora(pag, i, i + "quinze dias úteis".length);
ok(anc.citacao === "quinze dias úteis" && anc.prefixo.endsWith("é de ") && anc.sufixo.startsWith(", contados"), "cria âncora com citação e contexto");
ok(A.criarAncora(pag, 5, 5) === null, "seleção vazia não cria âncora");

// 1. Página igual: ok.
ok(A.localizar(pag, anc).estado === "ok", "mesmo texto: ok");
// 2. Texto inserido antes (a Visão leu um cabeçalho a mais): a âncora move junto.
const pag2 = "CABEÇALHO DA PÁGINA LIDO PELA VISÃO\n" + pag;
const l2 = A.localizar(pag2, anc);
ok(l2.estado === "movida" && pag2.slice(l2.inicio, l2.fim) === "quinze dias úteis", "texto deslocado: reencontra pela citação");
// 3. A citação some (texto da página mudou): a revalidar, nunca outro trecho.
ok(A.localizar(pag.replace("quinze dias úteis", "15 dias"), anc).estado === "revalidar", "citação sumiu: a revalidar");
// 4. Duas ocorrências: escolhe pelo contexto.
const ancApel = A.criarAncora(pag, pag.indexOf("apelação", 40), pag.indexOf("apelação", 40) + 8); // a 2ª "apelação"
const pag4 = "Nota do editor sobre apelação.\n" + pag;
const l4 = A.localizar(pag4, ancApel);
ok(l4.estado === "movida" && pag4.slice(l4.inicio - 12, l4.inicio).includes("interpor a"), "várias ocorrências: o contexto escolhe a certa");
// 5. Duas ocorrências sem contexto que desempate: a revalidar.
const ambigua = { citacao: "x", prefixo: "", sufixo: "", inicio: 999 };
ok(A.localizar("x x", ambigua).estado === "revalidar", "ocorrências empatadas: a revalidar");
// 6. Segmentos para pintar, sem sobreposição.
const locs = [{ id: "a", inicio: 0, fim: 10, estado: "ok" }, { id: "b", inicio: 5, fim: 15, estado: "movida" }, { id: "c", inicio: 20, fim: 25, estado: "revalidar" }];
const seg = A.segmentos("0123456789ABCDEFGHIJKLMNOPQ", locs);
ok(seg.map((s) => s.texto).join("") === "0123456789ABCDEFGHIJKLMNOPQ", "segmentos recompõem o texto");
ok(seg.filter((s) => s.id).map((s) => s.id + ":" + s.texto).join("|") === "a:0123456789|b:ABCDE", "sobreposição: a primeira vence; a revalidar não é pintada: " + JSON.stringify(seg));


// ---- v0.26: PDF ↔ texto da página ----
{
  const { compactar, selecaoPdfNaPagina, trechoNaCamada } = await import("../src/ancoras.js");
  const pag = "A prescrição extingue a preten-\nsão (art. 189). Violado o direito, nasce a pretensão.";
  // seleção vinda do PDF com quebra e espaços diferentes
  const r = selecaoPdfNaPagina(pag, "extingue a pretensão", 0);
  ok(r && pag.slice(r.inicio, r.fim) === "extingue a preten-\nsão", "seleção do PDF acha o trecho mesmo com hifenização de linha");
  // repetição: desempata pela posição
  const pag2 = "a pretensão aqui. Depois: a pretensão ali.";
  const camada2 = compactar(pag2).s;
  const pos = camada2.lastIndexOf("apretensão");
  const r2 = selecaoPdfNaPagina(pag2, "a pretensão", pos);
  ok(r2 && r2.inicio === pag2.lastIndexOf("a pretensão"), "trecho repetido: escolhe a ocorrência no mesmo lugar");
  ok(selecaoPdfNaPagina(pag, "texto que não existe", 0) === null, "trecho que não está na página: null (não grifa em outro lugar)");
  // ligadura ﬁ no PDF casa com fi no texto
  ok(!!selecaoPdfNaPagina("a figura", "a ﬁgura", 0), "ligadura do PDF casa com o texto extraído");
  // anotação → camada
  const ini = pag.indexOf("Violado"), fim = pag.indexOf(", nasce");
  const cam = compactar("A prescrição extingue a pretensão (art. 189). Violado o direito, nasce a pretensão.").s;
  const t = trechoNaCamada(pag, ini, fim, cam);
  ok(t && cam.slice(t[0], t[1]) === "Violadoodireito", "anotação do texto é reencontrada na camada do PDF");
}
if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: âncoras por página + citação + contexto (move junto, escolhe pelo contexto, a revalidar sem chutar; PDF ↔ texto da página)");
