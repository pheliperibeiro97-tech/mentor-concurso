// Frente 66 (interface pré-v0.36.0): conferências sem navegador. As medidas visuais (topo, cartão, compositor)
// estão no dev/e2e/e2e-interface-66.mjs; aqui, a regra das aspas e as amarrações no código-fonte.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { aspasDeExibicao } from "../src/util.js";
import { abasMateriaisHTML } from "../src/materiais-abas.js";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const ler = (f) => fs.readFileSync(path.join(SRC, f), "utf8");
let ok = 0, falhas = 0;
const t = (nome, cond, extra = "") => { if (cond) ok++; else { falhas++; console.log(`FALHA ${nome}${extra ? " · " + extra : ""}`); } };

// D-66a-q: «x» → “x” só na exibição
const casos = [
  ["a «b» c", "a “b” c"],
  ["«a «b» c»", "“a “b” c”"],
  ["«  com espaços  »", "“com espaços”"],
  ["abre « sem par", "abre “sem par"],
  ["fecha sem par »", "fecha sem par”"],
  ["sem aspas", "sem aspas"],
  ["“já curvas”", "“já curvas”"],
];
for (const [ent, esp] of casos) t(`aspas: ${JSON.stringify(ent)}`, aspasDeExibicao(ent) === esp, JSON.stringify(aspasDeExibicao(ent)));
t("aspas: nulo vira vazio", aspasDeExibicao(null) === "" && aspasDeExibicao(undefined) === "");
const cor = ler("screens/correcao.js");
t("correção: o cartão não usa mais <blockquote>", !/<blockquote/.test(cor));
t("correção: a exibição passa pela troca de aspas (itens, texto livre e impressão)", (cor.match(/aspasDeExibicao\(/g) || []).length >= 3 && /const ax = \(s\) => esc\(aspasDeExibicao\(s\)\)/.test(cor));
t("correção: critérios fora do <details> (à vista) e rotulados heurística", !/<details class="cor-metricas">/.test(cor) && /heurística/.test(cor));

// D-66d: tela cheia com os 4 cantos
const arquivos = [];
const andar = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) andar(p); else if (/\.(js|css|html)$/.test(f)) arquivos.push(p); } };
andar(SRC);
const antigos = arquivos.filter((p) => /maximize-2|minimize-2|⛶/.test(fs.readFileSync(p, "utf8"))).map((p) => path.relative(SRC, p));
t("ícones: nenhum maximize-2, minimize-2 ou ⛶ em src/", !antigos.length, antigos.join(", "));
const ic = ler("icones.js");
t("ícones: maximize, minimize e proportions registrados", /icons\/maximize\.svg/.test(ic) && /icons\/minimize\.svg/.test(ic) && /icons\/proportions\.svg/.test(ic));
t("ícones: «página inteira» do leitor usa proportions", /data-zoom="pagina"[^\n]*icone\("proportions"\)/.test(ler("leitor.js")));
t("ícones: o chat alterna maximize ↔ minimize", /icone\(exp \? "minimize" : "maximize"\)/.test(ler("chat.js")));

// D-66b: Aulas gravadas como aba de Materiais
const main = ler("main.js");
t("abas: rota gravacoes mantida, fora da barra (semNav)", /\{ id: "gravacoes",[^\n]*semNav: true/.test(main));
t("abas: em gravacoes a barra acende Materiais", /ROTA_NA_BARRA = \{ gravacoes: "documentos" \}/.test(main));
t("abas: «Aulas gravadas» alcançável pela paleta", /\{ id: "gravacoes", label: "Aulas gravadas"/.test(ler("paleta.js")));
const abas = abasMateriaisHTML("gravacoes");
t("abas: duas abas, a atual marcada", (abas.match(/data-materiais-aba=/g) || []).length === 2 && /class="on"[^>]*data-materiais-aba="gravacoes"/.test(abas) && /aria-selected="true"[^>]*data-materiais-aba="gravacoes"/.test(abas));
t("abas: ligadas nas duas telas", /abasMateriaisHTML\("documentos"\)/.test(ler("screens/documentos.js")) && /abasMateriaisHTML\("gravacoes"\)/.test(ler("screens/gravacoes.js")));

// D-66c (revisto pelo usuário): o cronômetro se junta ao Mentor no topo
t("topo: Mentor seguido da vaga do cronômetro", /data-tb-mentor[^\n]*\r?\n(?:\s*<!--[\s\S]*?-->\r?\n)?\s*<span class="tb-crono-vaga"/.test(main));
t("topo: o encaixe é chamado ao desenhar o topo", /encaixarCronoNoTopo\(\);/.test(main) && /export function encaixarCronoNoTopo\(\)/.test(ler("cronometro.js")));
t("topo: o Mentor não some mais no celular", !/\.tb-mentor \{ display: none; \}/.test(ler("styles.css")));

// D-66e: compositor em pílula
const chat = ler("chat.js");
t("compositor: pílula com o campo e o clipe dentro", /<div class="chat-campo">\s*<textarea id="chat-in"[\s\S]*?<label class="chat-clip"[\s\S]*?<\/label>\s*<\/div>/.test(chat));
t("compositor: placeholder curto até 440 px", /matchMedia\("\(max-width: 440px\)"\)/.test(chat));
t("compositor: estado vazio acompanha o texto", /classList\.toggle\("vazio", !input\.value\.trim\(\)\)/.test(chat));

// D-66f (a): espelho da banca colado pelo usuário: guardado e mostrado, fora do pedido à IA
const store = ler("store.js");
const iniCorr = store.indexOf("async corrigirRedacao(");
const corpoCorr = store.slice(iniCorr, store.indexOf("removerRedacao(", iniCorr));
const chamadaIA = (corpoCorr.match(/iaProv\.corrigirDiscursiva\([\s\S]*?\}\)/) || [""])[0];
t("espelho da banca: store recebe espelhoUsuario e grava só se não vazio (aparado)", /espelhoUsuario = ""/.test(corpoCorr) && /const eu = typeof espelhoUsuario === "string" \? espelhoUsuario\.trim\(\) : "";\s*if \(eu\) r\.espelhoUsuario = eu;/.test(corpoCorr));
// Frente 67 (D-67a): o espelho da banca passou a ir para a IA, no lugar do prévio (substitui a regra da 66).
t("espelho da banca: vai para a IA (D-67a)", chamadaIA && /espelhoUsuario/.test(chamadaIA) && /espelhoUsuario/.test(ler("ia-provider.js")));
t("espelho da banca: campo recolhido só na discursiva, ligado ao rascunho e ao corrigir", /ehDiscursiva\s*\? `<details class="cor-esp-usuario-campo"/.test(cor) && /Espelho da banca \(opcional\)/.test(cor) && /rascunho\.espelhoUsuario = e\.target\.value/.test(cor) && /espelhoUsuario: ehDiscursiva \? rascunho\.espelhoUsuario : ""/.test(cor));
t("espelho da banca: pílula no cartão só quando há texto, com a troca de aspas", /const eu = typeof r\.espelhoUsuario === "string" && r\.espelhoUsuario\.trim\(\) \? r\.espelhoUsuario : "";/.test(cor) && /\$\{eu \? `<details class="cor-esp-banca cor-det">[^`]*Espelho da banca<\/summary><div class="cor-resposta-txt">\$\{ax\(eu\)\}/.test(cor));
t("espelho da banca: na impressão, com a troca de aspas", /r\.espelhoUsuario \? `[^`]*<b>Espelho da banca:<\/b> \$\{esc\(aspasDeExibicao\(r\.espelhoUsuario\)\)\}/.test(cor));

console.log(`${ok} OK / ${falhas} falha(s)`);
if (falhas) process.exit(1);
