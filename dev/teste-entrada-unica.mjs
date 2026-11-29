// Teste do reconhecimento de tipo da entrada única (src/entrada-unica.js), Onda 3.
// Uso: node dev/teste-entrada-unica.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
// O módulo importa util/icones (navegador); para o teste basta a parte pura, então stubs.
const { readFileSync, writeFileSync, mkdtempSync } = await import("node:fs");
const { tmpdir } = await import("node:os");
const { join } = await import("node:path");
const dir = mkdtempSync(join(tmpdir(), "eu-"));
writeFileSync(join(dir, "util.js"), "export const esc = (s) => String(s);");
writeFileSync(join(dir, "icones.js"), "export const icone = () => '';");
writeFileSync(join(dir, "eu.mjs"), readFileSync(resolve(aqui, "..", "src/entrada-unica.js"), "utf8"));
const E = await import(pathToFileURL(join(dir, "eu.mjs")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const tipo = (t, o) => (E.detectarTipo(t, o) || {}).tipo;

ok(tipo("(TJSP 2023) Concedida a tutela antecipada, a decisão:\na) faz coisa julgada.\nb) torna-se estável.\nc) perde a eficácia.\nd) depende de sentença.\nGabarito: B") === "questao", "questão com alternativas a) b) c) d)");
ok(tipo("Qual o prazo? | 15 dias | *15 dias úteis | 30 dias") === "questao", "questão no formato com * na correta");
ok(tipo("Julgue o item: a apelação tem efeito suspensivo como regra. Certo ou errado?") === "questao-ce", "item de certo ou errado");
ok(tipo("Prazo de apelação | 15 dias úteis | Esqueci") === "erro", "erro: descrição | resposta | motivo");
ok(tipo("Capital do Brasil ; Brasília\nPrazo da apelação ; 15 dias úteis") === "flashcard", "flashcards: frente ; verso");
ok(tipo("Lei 8.078/90") === "lei", "referência de lei");
ok(tipo("CPC art. 300") === "lei", "referência a código com artigo");
ok(tipo("Revisar tutela provisória amanhã às 19h") === "tarefa", "tarefa: começa com ação");
ok(tipo("A tutela de urgência exige probabilidade do direito e perigo de dano. ".repeat(6)) === "resumo", "texto corrido vira resumo/anotação");
ok(tipo("qualquer coisa", { arquivos: 2 }) === "material", "arquivo anexado vira material");
ok(E.detectarTipo("   ") === null, "texto vazio não é nada");
ok((E.detectarTipo("Prazo de apelação | 15 dias úteis").alternativas || []).length > 0, "sempre oferece outros tipos para trocar");
const qs = [{ enunciado: "Concedida a tutela antecipada requerida em caráter antecedente, se não for interposto recurso, a decisão" }];
ok(!!E.questaoParecida("Concedida a tutela antecipada requerida em caráter antecedente, se não for interposto recurso, a decisão:\na) x", qs), "acusa questão parecida com uma que já existe");
ok(!E.questaoParecida("Sobre a responsabilidade civil do Estado por atos de seus agentes", qs), "não acusa questão diferente");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: entrada única (reconhecimento de 8 tipos, alternativas, questão parecida)");
