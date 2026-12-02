// «Como este resumo foi feito» sai do texto da página (v0.24j). Uso: node dev/teste-relatorio-resumo.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const { separarRelatorioLegado } = await import(pathToFileURL(resolve(aqui, "..", "src/relatorio-resumo.js")).href);
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };
const legado = '<blockquote class="rt-callout"><p><b>Como este resumo foi feito</b></p><ul><li>Material: 297.793 caracteres, divididos em 5 partes, na ordem.</li><li>Sintetizado pela IA: 5 de 5 partes.</li></ul></blockquote><h3>Definição</h3><p>O regime jurídico.</p><p><i>Citados no material e não mencionados neste resumo (3): art. 186, CC; Lei 8.112/1990; Súmula 7 do STJ. Confira-os no material.</i></p>';
const r = separarRelatorioLegado(legado);
ok(r.relatorio && r.relatorio.linhas.length === 2 && /297\.793/.test(r.relatorio.linhas[0]), "linhas do quadro do topo saem do texto");
ok(JSON.stringify(r.relatorio.faltam) === JSON.stringify(["art. 186, CC", "Lei 8.112/1990", "Súmula 7 do STJ"]), `lista final vira «faltam» (veio ${JSON.stringify(r.relatorio.faltam)})`);
ok(r.html === "<h3>Definição</h3><p>O regime jurídico.</p>", `sobra só o resumo (veio ${r.html})`);
const org = separarRelatorioLegado('<blockquote class="rt-callout"><p><b>Como esta página foi montada</b></p><ul><li>Cobertura: 1 de 1.</li></ul></blockquote><h3>Fonte</h3>');
ok(org.relatorio && org.relatorio.titulo === "Como esta página foi montada" && org.html === "<h3>Fonte</h3>", "página organizada antiga também");
const comum = '<blockquote class="rt-callout"><p><b>Atenção:</b> pegadinha.</p></blockquote><p>texto</p>';
ok(separarRelatorioLegado(comum).relatorio === null && separarRelatorioLegado(comum).html === comum, "destaque do próprio resumo NÃO é tocado");
const cortado = separarRelatorioLegado('<p>x</p><p><i>Citados no material e não mencionados neste resumo (41): a; b…. Confira-os no material.</i></p>');
ok(cortado.relatorio && JSON.stringify(cortado.relatorio.faltam) === JSON.stringify(["a", "b"]), `lista cortada com «…» (veio ${JSON.stringify(cortado.relatorio && cortado.relatorio.faltam)})`);
if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("relatório do resumo: todos os casos ok.");
