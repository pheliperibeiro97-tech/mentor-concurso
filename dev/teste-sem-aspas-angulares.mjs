// Frente 68, Etapa C (D-68b/f/g): nenhum «» nos TEXTOS do app (literais de string e de template), fora de uma
// lista FECHADA de exceções. Comentários de código não contam (D-68g). node dev/teste-sem-aspas-angulares.mjs
// Exceções:
//   - src/ia-provider.js inteiro: prompts da IA (D-68f; mudar o texto mexe no comportamento da IA);
//   - 4 textos enviados à IA fora dele (EXCECOES_TEXTO);
//   - rotinas que TRATAM «» vindos de fora (lei, PDF, resposta da IA) ou de dado já gravado: só como regex, e só
//     nos arquivos de ROTINAS.
// Cada exceção tem de existir (lista fechada: exceção que sumiu do código também falha).
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import * as acorn from "acorn";
import { esc, negritoNovidade, aspasDeExibicao } from "../src/util.js";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let falhas = 0; const ok = (c, m) => { if (!c) { falhas++; console.log("- " + m); } };

const ARQ_PROMPTS = ["src/ia-provider.js"];
const EXCECOES_TEXTO = [
  ["src/explicacao-ia.js", "as bancas costumam"],   // regra de explicação, enviada à IA
  ["src/complementos.js", "Trechos entre «"],       // REGRA_COMPLEMENTO, enviada à IA
  ["src/chat-contexto.js", "`«${corta("],           // pedidos antigos resumidos para a IA
  ["src/store.js", "- id=${c.id} | ${c.nome}"],     // candidatos enviados à IA no refino das avulsas
];
const ROTINAS = ["src/busca.js", "src/mentor-conferencia.js", "src/modalidades-banca.js", "src/questoes-conferencia.js", "src/questoes-reais.js",
  "src/store.js", "src/util.js", "src/screens/leiseca.js"];

const arquivos = [];
const andar = (p) => { for (const f of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, f.name); if (f.isDirectory()) andar(q); else if (/\.m?js$/.test(f.name)) arquivos.push(q); } };
andar(path.join(RAIZ, "src"));
const usadas = new Set(); const rotinasVistas = new Set(); const fora = [];
for (const f of arquivos) {
  const rel = path.relative(RAIZ, f).replace(/\\/g, "/"); const src = fs.readFileSync(f, "utf8");
  if (!/[«»]/.test(src) || ARQ_PROMPTS.includes(rel)) continue;
  const linhas = src.split("\n");
  for (const t of acorn.tokenizer(src, { ecmaVersion: "latest", sourceType: "module" })) {
    const tipo = t.type.label; const bruto = src.slice(t.start, t.end);
    if (!/[«»]/.test(bruto)) continue;
    const linha = src.slice(0, t.start).split("\n").length; const txt = linhas[linha - 1];
    if (tipo === "regexp") { if (ROTINAS.includes(rel)) rotinasVistas.add(rel); else fora.push(`${rel}:${linha} (regex fora das rotinas)`); continue; }
    if (tipo !== "string" && tipo !== "template") continue;
    const ex = EXCECOES_TEXTO.find(([a, marca]) => a === rel && txt.includes(marca));
    if (ex) { usadas.add(ex.join("|")); continue; }
    fora.push(`${rel}:${linha}: ${txt.trim().slice(0, 120)}`);
  }
}
ok(!fora.length, `«» em texto do app fora das exceções (${fora.length}):\n  ${fora.slice(0, 20).join("\n  ")}`);
for (const ex of EXCECOES_TEXTO) ok(usadas.has(ex.join("|")), `exceção sem uso (a lista é fechada; tire-a ou corrija): ${ex.join(" · ")}`);
for (const r of ROTINAS) ok(rotinasVistas.has(r), `rotina listada sem regex com «»: ${r}`);
// prompts preservados: os 100 «» dos textos do ia-provider (contagem da main d476993) continuam lá, menos os 2 da
// mensagem antiga da busca na web («Desligue «Buscar na web»…»), que saiu na frente 70 (Onda 1) junto com a mensagem
// e os 2 de «todas as anteriores» do prompt antigo de múltipla escolha e os 24 das regras (2) e (6) do prompt antigo de
// flashcards («só o que o conteúdo diz», exclusividade), reescritos na Onda 2 (material como base, não teto)
const iaSrc = fs.readFileSync(path.join(RAIZ, ARQ_PROMPTS[0]), "utf8"); let nIA = 0;
for (const t of acorn.tokenizer(iaSrc, { ecmaVersion: "latest", sourceType: "module" })) if (t.type.label === "string" || t.type.label === "template") nIA += (iaSrc.slice(t.start, t.end).match(/[«»]/g) || []).length;
// Onda 3a (20/12/2026): +4 nos prompts novos do professor e da conversa (comentarQuestaoProfessor, conversarSobre).
// Onda 6 (20/12/2026): +12 nos exemplos do pedido vago do roteador (interpretarComando) e no «Proponho:».
// e +4 no professor falar em segunda pessoa («você marcou…», nunca «o aluno marcou»).
// Frente 72: +6 nos exemplos de pergunta que se responde («cai muito?», «como a banca cobra?», …).
ok(nIA === 98, `prompts da IA preservados (D-68f): ${nIA} de 98 «» nos textos do ia-provider`);

// Novidades: **nome** vira <b> DEPOIS do esc (nada do texto vira marcação)
ok(negritoNovidade(esc("Use **Gerar com IA** agora")) === "Use <b>Gerar com IA</b> agora", "novidades: ** vira negrito");
ok(negritoNovidade(esc("**<img src=x onerror=alert(1)>**")) === "<b>&lt;img src=x onerror=alert(1)&gt;</b>", "novidades: marcação do texto continua escapada");
ok(negritoNovidade(esc("2 * 3 = 6")) === "2 * 3 = 6", "novidades: asterisco solto fica como está");
const novSrc = fs.readFileSync(path.join(RAIZ, "src/novidades.js"), "utf8");
const itens = [...acorn.tokenizer(novSrc, { ecmaVersion: "latest", sourceType: "module" })].filter((t) => t.type.label === "string").map((t) => t.value);
ok(itens.every((i) => ((i.match(/\*\*/g) || []).length % 2) === 0), "novidades: todo ** tem par");
ok(itens.some((i) => /\*\*Gerar com IA\*\*/.test(i)), "novidades: nomes do app marcados para negrito");
ok(!novSrc.split("\n").some((l) => /^\s*titulo: ".*\*\*/.test(l)), "novidades: título da versão (já em negrito, sem conversão) sem **");

// Rotina de leitura do cartão (Lei Seca): acha o trecho com « (cartão antigo) e com “ (novo)
const leiseca = fs.readFileSync(path.join(RAIZ, "src/screens/leiseca.js"), "utf8");
ok(/u\.frente\.search\(\/\[«“\]\/\)/.test(leiseca), "Lei Seca: trecho do cartão aceita « (antigo) e “ (novo)");

// aspasDeExibicao (Frente 66) intacta
ok(aspasDeExibicao("a «b» c") === "a “b” c", "aspasDeExibicao intacta");

if (falhas) { console.log(`FALHOU: ${falhas}`); process.exit(1); }
console.log("ok: sem-aspas-angulares (Frente 68, Etapa C)");
