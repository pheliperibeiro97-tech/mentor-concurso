// Frente 74, E3 (Nota × Caderno): «Levar ao Caderno» e o formato novo de dados.
// - o bloco leva os grifos (com a cor, a citação e o comentário) e as notas, agrupados por página;
// - o filtro da janela vale (cor, com ou sem comentários e notas);
// - levar de novo à mesma página TROCA só o bloco (não duplica) e preserva o texto do aluno fora dele;
// - blocos de dois materiais na mesma página não se misturam;
// - nota antiga (página do Caderno) vira texto simples;
// - mesclagem entre aparelhos: notas do material criadas em dois aparelhos ficam as duas; a apagada
//   num aparelho não volta; o vínculo `paginaCadernoId` anda como campo do material; uma página
//   antiga marcada como «juntada» num aparelho e editada no outro fica com as duas mudanças.
// Uso: node dev/teste-caderno-exportar.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const imp = (f) => import(pathToFileURL(resolve(aqui, "..", "src", f)).href);
const { montarBlocoGrifos, contarBloco, acharBloco, porBlocoNaPagina, textoDeHTML, materiaisComBloco } = await imp("grifos-caderno.js");
const { mesclar } = await imp("mesclagem.js");
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const grifos = [
  { pagina: 3, cor: "vermelho", citacao: "prazo de 15 dias úteis", nota: "cai sempre", inicio: 40 },
  { pagina: 3, cor: "amarelo", citacao: "apelação", nota: "", inicio: 10 },
  { pagina: 1, cor: "verde", citacao: "conceito <de> recurso", nota: "rever\n\nsegunda linha", inicio: 0 },
];
const notas = [{ pagina: 3, texto: "Lembrar do art. 1.003" }, { pagina: 5, texto: "Página sem grifo" }];
const doc = "doc_abc1";
const b1 = montarBlocoGrifos({ docId: doc, titulo: "Aula 1", grifos, notas, quando: "22/12/2026 10:00" });
ok(b1.startsWith('<div class="rt-grifos">') && b1.endsWith("</div>"), "bloco começa e termina no div marcado");
ok(/Grifos e notas de <span class="rt-doc-link" data-doc-id="doc_abc1">Aula 1<\/span>/.test(b1), "título com o atalho do material");
ok(b1.indexOf("Página 1") < b1.indexOf("Página 3") && b1.indexOf("Página 3") < b1.indexOf("Página 5"), "páginas em ordem");
ok(b1.indexOf("apelação") < b1.indexOf("prazo de 15"), "grifos na ordem do texto da página");
ok(/rt-callout rt-callout-vermelho"><p><b>Cai em prova<\/b>/.test(b1) && /rt-callout rt-callout-amarelo"><p><b>Importante<\/b>/.test(b1) && /class="rt-callout"><p><b>Entendi \/ revisar<\/b>/.test(b1), "cada cor com o nome único (D-74c) e a caixa da cor");
ok(/conceito &lt;de&gt; recurso/.test(b1), "citação escapada");
ok(/<i>Comentário:<\/i> rever<\/p><p>segunda linha/.test(b1), "comentário com parágrafos");
ok(/<b>Nota da página:<\/b> Lembrar do art\. 1\.003/.test(b1) && /Página sem grifo/.test(b1), "notas entram, inclusive em página sem grifo");
ok(/data-doc-pag="3">abrir na pág\. 3</.test(b1), "atalho para a página do material");
ok(!/<div[^>]*>[\s\S]*<div/.test(b1.slice(1)), "sem div dentro do bloco");

// Filtro
const bV = montarBlocoGrifos({ docId: doc, titulo: "Aula 1", grifos, notas, filtro: { cor: "vermelho", comNotas: true } });
ok(/prazo de 15/.test(bV) && !/apelação/.test(bV) && /Lembrar do art/.test(bV) && !/Página sem grifo/.test(bV), "filtro por cor: só a cor e as notas das páginas dela");
const bS = montarBlocoGrifos({ docId: doc, titulo: "Aula 1", grifos, notas, filtro: { cor: "todas", comNotas: false } });
ok(!/Comentário/.test(bS) && !/Nota da página/.test(bS), "sem comentários e notas");
const c1 = contarBloco({ grifos, notas, filtro: { cor: "todas", comNotas: true } });
ok(c1.grifos === 3 && c1.notas === 2, "contagem do que vai");

// Pôr na página e trocar
const pagina = "<p>Meu texto antes.</p>";
const p1 = porBlocoNaPagina(pagina, doc, b1);
ok(!p1.trocou && p1.html.startsWith("<p>Meu texto antes.</p>" + b1), "primeira vez: acrescenta no fim, depois do texto do aluno");
const comMais = p1.html + "<p>Escrevi depois do bloco.</p>";
const b2 = montarBlocoGrifos({ docId: doc, titulo: "Aula 1 (nova)", grifos: grifos.slice(0, 1), notas: [], quando: "23/12/2026" });
const p2 = porBlocoNaPagina(comMais, doc, b2);
ok(p2.trocou, "segunda vez: troca");
ok((p2.html.match(/class="rt-grifos"/g) || []).length === 1, "não duplica o bloco");
ok(/Meu texto antes\./.test(p2.html) && /Escrevi depois do bloco\./.test(p2.html), "preserva o texto do aluno antes e depois");
ok(/Aula 1 \(nova\)/.test(p2.html) && !/apelação/.test(p2.html), "o bloco é o novo");

// Dois materiais na mesma página
const outro = montarBlocoGrifos({ docId: "doc_xyz9", titulo: "Aula 2", grifos: [{ pagina: 2, cor: "amarelo", citacao: "outro" }], notas: [] });
const p3 = porBlocoNaPagina(p2.html, "doc_xyz9", outro);
ok(!p3.trocou && (p3.html.match(/class="rt-grifos"/g) || []).length === 2, "bloco de outro material entra ao lado");
const p4 = porBlocoNaPagina(p3.html, doc, b1);
ok(p4.trocou && /outro/.test(p4.html) && /apelação/.test(p4.html), "trocar um não mexe no do outro material");
ok(JSON.stringify(materiaisComBloco(p4.html)) === JSON.stringify([doc, "doc_xyz9"]), "materiais com bloco na página");
// O editor pode acrescentar classe ou atributo ao div: o bloco continua sendo achado.
const editado = p4.html.replace('<div class="rt-grifos">', '<div class="rt-grifos rt-ind-1" title="x">');
ok(!!acharBloco(editado, doc), "acha o bloco com classe a mais");
ok(acharBloco("<p>sem bloco</p>", doc) === null, "página sem bloco");

// Nota antiga → texto
ok(textoDeHTML("<p>linha 1<br>linha 2</p><p>outro &amp; mais</p>") === "linha 1\nlinha 2\n\noutro & mais", "texto da nota antiga");

// Mesclagem entre aparelhos (o formato novo)
const T0 = "2026-12-22T09:00:00.000Z";
const em = (min) => new Date(Date.parse(T0) + min * 60000).toISOString();
const snap = (perfil, quando) => ({ modificadoEm: quando, config: {}, perfis: [perfil], _sync: { app: "mentor-concurso", versao: 2, atualizadoEm: quando } });
const clone = (o) => JSON.parse(JSON.stringify(o));
const perfil = () => ({
  id: "p1", nome: "TJSP",
  documentos: [{ id: doc, titulo: "Aula 1" }],
  resumos: [{ id: "r-antiga", titulo: "Aula 1 (pág. 3)", conteudoHTML: "<p>nota velha</p>", origem: { tipo: "nota-rapida", tela: "leitor", docId: doc, pagina: 3 } }],
  notasMaterial: [{ id: "n0", docId: doc, pagina: 1, texto: "base", criadoEm: T0 }],
});
const base = snap(perfil(), T0);
const A = clone(base); const B = clone(base);
A.perfis[0].notasMaterial.push({ id: "nA", docId: doc, pagina: 2, texto: "do computador", criadoEm: em(1) });
B.perfis[0].notasMaterial.push({ id: "nB", docId: doc, pagina: 4, texto: "do celular", criadoEm: em(2) });
B.perfis[0].notasMaterial = B.perfis[0].notasMaterial.filter((n) => n.id !== "n0"); // apagada no celular
A.perfis[0].documentos[0].paginaCadernoId = "r-nova";
A.perfis[0].resumos.push({ id: "r-nova", titulo: "Grifos e notas: Aula 1", conteudoHTML: b1, origem: { tipo: "grifos-material", docId: doc } });
A.perfis[0].resumos[0].origem.juntadaEm = em(3); // juntada no computador
B.perfis[0].resumos[0].conteudoHTML = "<p>nota velha, corrigida no celular</p>"; // editada no celular
A.modificadoEm = em(3); A._sync.atualizadoEm = em(3);
B.modificadoEm = em(4); B._sync.atualizadoEm = em(4);
const r = mesclar({ base, local: A, remoto: B, agora: em(10) }).estado;
const P = r.perfis[0];
const ids = (P.notasMaterial || []).map((n) => n.id).sort();
ok(JSON.stringify(ids) === JSON.stringify(["nA", "nB"]), "notas dos dois aparelhos ficam; a apagada não volta: " + JSON.stringify(ids));
ok(P.documentos[0].paginaCadernoId === "r-nova" && P.resumos.some((x) => x.id === "r-nova"), "vínculo e página nova chegam");
const antiga = P.resumos.find((x) => x.id === "r-antiga");
ok(antiga && antiga.origem.juntadaEm === em(3) && /corrigida no celular/.test(antiga.conteudoHTML), "página antiga: marca de juntada e a edição do outro aparelho");
// Aparelho com versão antiga (sem notasMaterial): a coleção do novo continua
const velho = clone(base); delete velho.perfis[0].notasMaterial; velho._sync.versao = 1; velho.modificadoEm = em(5); velho._sync.atualizadoEm = em(5);
const r2 = mesclar({ base: null, local: A, remoto: velho, agora: em(10) }).estado;
ok((r2.perfis[0].notasMaterial || []).length >= 2, "snapshot de versão antiga sem a coleção não apaga as notas do material");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-caderno-exportar: OK");
