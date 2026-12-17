// Teste unitário da Frente 68, Etapa B (Caderno e Materiais): pré-seleção do «Gerar» (docsDaPagina), textos do
// índice, da importação e do guia. O comportamento no navegador está em dev/e2e/e2e-caderno-68b.mjs.
// Uso: node dev/teste-caderno-68b.mjs
import { registerHooks } from "node:module";
import fs from "node:fs";
registerHooks({
  load(url, ctx, next) {
    if (url.includes(".svg")) return { format: "module", shortCircuit: true, source: "export default '<svg></svg>';" };
    return next(url, ctx);
  },
});
const erros = [];
const ok = (cond, msg) => { if (!cond) erros.push(msg); };
const ler = (f) => fs.readFileSync(new URL("../src/" + f, import.meta.url), "utf8");

// B5: materiais com atalho na página, na ordem, sem repetir, só os que existem.
const cad = ler("screens/caderno.js");
const m = cad.match(/export function docsDaPagina\(st, r\) \{([\s\S]*?)\n\}/);
ok(!!m, "docsDaPagina existe");
if (m) {
  const docsDaPagina = new Function("st", "r", m[1]);
  const st = { documentos: [{ id: "a" }, { id: "b" }] };
  const html = '<p><span class="rt-doc-link" data-doc-id="b">B</span> <span class="rt-doc-link" data-doc-id="a">A</span> <span class="rt-doc-link" data-doc-id="b">B</span> <span class="rt-doc-link" data-doc-id="x">apagado</span></p>';
  ok(JSON.stringify(docsDaPagina(st, { conteudoHTML: html })) === '["b","a"]', "docsDaPagina: ordem, sem repetir, sem o excluído");
  ok(JSON.stringify(docsDaPagina(st, { conteudoHTML: "<p>nada</p>" })) === "[]", "docsDaPagina: página sem atalho");
  ok(JSON.stringify(docsDaPagina(st, null)) === "[]", "docsDaPagina: sem página");
}
// B3 (D-68c): o diálogo do PDF não oferece mais «Vincular material já existente»; o botão pergunta a origem.
ok(!/value: "vincular"/.test(cad) && !/label: "Vincular material já existente"/.test(cad), "PDF sem a opção «Vincular material já existente»");
ok(/label: "Dos Materiais"/.test(cad) && /label: "Do computador"/.test(cad) && /aoImportar/.test(cad), "Importar: «Dos Materiais» e «Do computador»");
// B4: menu do atalho.
ok(/label: "Ler e anotar"/.test(cad) && /label: "Gerar a partir deste material"/.test(cad), "menu do atalho: Ler e anotar / Gerar");
// B1: busca nos nomes dos cadernos.
ok(/data-action="cad-busca-cad"/.test(cad) && /"cad-busca-cad": \(el\) =>/.test(cad), "busca acha caderno pelo nome");
// B2: índice da página.
const ind = ler("indice-resumo.js");
ok(/Índice da página <span class="ind-qtd">/.test(ind) && /data-tip", "Atalhos para os títulos e quadros desta página"/.test(ind) && !/aria-label="Neste resumo"|} Neste resumo </.test(ind), "Índice da página, com dica");
// Editor: os ganchos são opcionais (Resumos, sem eles, segue igual).
const ed = ler("editor-rico.js");
ok(/\{ aoMudar, docs = null, aoImportar = null \} = \{\}/.test(ed) && /if \(aoImportar\) aoImportar\(abrirArquivo\); else abrirArquivo\(\);/.test(ed) && /if \(docs && docs\.menu\) docs\.menu\(id, c\); else if \(docs && docs\.abrir\) docs\.abrir\(id\);/.test(ed), "ganchos opcionais no editor");
// Guia (pedido da auditora): cores do Destaque, linhas e colunas da tabela, importação e busca por caderno.
const { GUIA } = await import("../src/guia.js");
const g = (GUIA.find((s) => s.id === "resumos") || {}).html || "";
ok(/7 cores/.test(g) && /inserir ou excluir linha e coluna/.test(g) && /Dos Materiais/.test(g) && /nome dos cadernos/.test(g) && /Índice da página/.test(g), "guia atualizado");
ok(!/<b>!<\/b> destaque/.test(g) && /<b>\*<\/b> lista/.test(g), "guia: atalhos corretos (* lista; sem ! destaque)");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("ok: Frente 68, Etapa B (busca por caderno, índice, importação, atalho, Gerar, guia)");
