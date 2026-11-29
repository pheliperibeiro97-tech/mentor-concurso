// Teste do medidor e do teto de gasto com IA (src/ia-uso.js e os ganchos em ia-provider.js),
// Onda 2. O ponto principal: atingido o teto, NADA sai para a rede.
// Uso: node dev/teste-ia-uso.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const U = await import(pathToFileURL(resolve(aqui, "..", "src/ia-uso.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

// Armazém e relógio falsos.
const armazem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
let agora = new Date(2026, 10, 29, 10, 0, 0);
const M = U.criarMedidor({ armazem: armazem(), agora: () => agora });

// Preço e família.
ok(U.familiaDoModelo("gemini-3.1-flash-lite") === "flash-lite" && U.familiaDoModelo("gemini-3.6-flash") === "flash", "família do modelo");
ok(Math.abs(U.custoUSD("gemini-3.1-flash-lite", 1e6, 1e6) - 2.8) < 1e-9, "Flash-Lite: US$ 0,30 + 2,50 por milhão (preço conferido)");
ok(U.custoUSD("gemini-x-pro", 1000, 1000) > U.custoUSD("gemini-3.1-flash-lite", 1000, 1000), "modelo não conferido é estimado para MAIS, nunca para menos");

// Registro e resumo.
M.registrar({ modelo: "gemini-3.1-flash-lite", entrada: 4000, saida: 500, tipo: "chat" });
M.registrar({ modelo: "gemini-3.1-flash-lite", entrada: 4000, saida: 500, tipo: "chat" });
let r = M.resumo();
ok(r.dia.chamadas === 2 && r.dia.entrada === 8000 && r.mes.chamadas === 2, "conta chamadas e tokens no dia e no mês");
ok(Math.abs(r.dia.usd - 2 * (4000 * 0.3 + 500 * 2.5) / 1e6) < 1e-12, "custo estimado bate com a conta à mão");

// Teto: abaixo passa; no teto bloqueia; liberado passa; dia seguinte zera o dia.
ok(M.verificar({ diaUSD: 1 }).ok, "abaixo do teto passa");
ok(M.verificar({}).ok && M.verificar({ diaUSD: 0, mesUSD: 0 }).ok, "sem teto, nunca bloqueia");
ok(!M.verificar({ diaUSD: 0.004 }).ok && M.verificar({ diaUSD: 0.004 }).motivo === "dia", "no teto diário, bloqueia");
ok(M.verificar({ diaUSD: 0.004 }, M.hoje()).ok, "liberado até o fim de hoje, passa");
ok(M.verificar({ diaUSD: 0.0055 }).fracao >= 0.8, "informa a fração usada (para o aviso de 80%)");
agora = new Date(2026, 10, 30, 9, 0, 0);
ok(M.resumo().dia.chamadas === 0 && M.resumo().mes.chamadas === 2, "virou o dia: zera o dia, mantém o mês");
ok(M.verificar({ diaUSD: 0.004 }, "2026-11-29").ok, "a liberação de ontem não vale... mas o dia novo está zerado, então passa");
ok(!M.verificar({ mesUSD: 0.004 }, "2026-11-29").ok, "a liberação de ontem não vale para o teto do mês");
agora = new Date(2026, 11, 1, 9, 0, 0);
ok(M.resumo().mes.chamadas === 0, "virou o mês: zera o mês");

// Integração: com o teto atingido, o provedor NÃO chama a rede e o erro é TETO_IA.
Object.defineProperty(globalThis, "localStorage", { value: armazem(), configurable: true, writable: true });
const P = await import(pathToFileURL(resolve(aqui, "..", "src/ia-provider.js")).href);
const U2 = await import(pathToFileURL(resolve(aqui, "..", "src/ia-uso.js")).href); // mesma instância que o provedor usa
U2.medidor.registrar({ modelo: "gemini-3.1-flash-lite", entrada: 1e6, saida: 1e6 }); // ~US$ 2,80 hoje
let chamadasRede = 0;
globalThis.fetch = async () => { chamadasRede++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "[]" }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }), { status: 200 }); };
const cfg = { iaProvider: "gemini", iaKey: "chave-de-teste", iaModelo: "gemini-3.1-flash-lite" };
let erro = null;
try { await P.gerarFlashcards({ ...cfg, iaTetoDiaUSD: 1 }, { texto: "x", contexto: "y", n: 1 }); } catch (e) { erro = e; }
ok(erro && erro.code === "TETO_IA", `teto atingido: o provedor recusa com TETO_IA (veio: ${erro && (erro.code || erro.message)})`);
ok(chamadasRede === 0, `teto atingido: NENHUMA requisição sai para a rede (saíram ${chamadasRede})`);
erro = null;
try { await P.gerarEmbedding({ ...cfg, iaTetoMesUSD: 1 }, "pergunta"); } catch (e) { erro = e; }
ok(erro && erro.code === "TETO_IA" && chamadasRede === 0, "o teto vale também para o embedding");
// Sem teto, a chamada sai e o uso é registrado com os tokens que a API devolveu.
const antes = U2.medidor.resumo().dia.chamadas;
try { await P.gerarFlashcards(cfg, { texto: "x", contexto: "y", n: 1 }); } catch (_) {}
ok(chamadasRede === 1 && U2.medidor.resumo().dia.chamadas === antes + 1, "sem teto, a chamada sai e o uso é registrado");

// Teto padrão: US$ 5/mês enquanto o usuário não mexeu; 0 salvo = sem teto.
ok(U.tetoDaConfig({}).mesUSD === 5 && U.tetoDaConfig({}).diaUSD === 0, "sem configuração, o teto é US$ 5 por mês");
ok(U.tetoDaConfig({ iaTetoMesUSD: 0 }).mesUSD === 0, "0 salvo pelo usuário = sem teto (o padrão não volta)");
ok(U.tetoDaConfig({ iaTetoMesUSD: 12 }).mesUSD === 12, "o valor do usuário vale");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: medidor e teto de gasto com IA (o teto bloqueia antes de qualquer requisição)");
