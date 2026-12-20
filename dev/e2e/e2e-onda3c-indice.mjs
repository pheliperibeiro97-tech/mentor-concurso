// Ponta a ponta da Onda 3c: o índice por SIGNIFICADO automático (A2/C5). IA simulada, dados sintéticos.
// node e2e-onda3c-indice.mjs <saida>
//  - liga sozinho na abertura (sem «Atualizar índice») e prepara primeiro o que o aluno fez à mão e o material do
//    tópico estudado agora;
//  - respeita o tamanho da rodada e o orçamento do dia; vetor em 8 bits; o índice sobrevive a recarregar;
//  - não repinta a tela nem tira o foco de quem está digitando; nada de aviso de cota;
//  - chave principal sem cota: segue pelas outras (inclusive a terceira); todas sem cota: para até amanhã, calado;
//  - a busca do chat usa o índice novo; o roteador recebe todos os materiais (A3).
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-onda3c"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

// Embedding simulado: saco de palavras espalhado em 768 posições (textos com as mesmas palavras ficam próximos).
const vetorDe = (t) => { const v = new Array(768).fill(0); for (const w of String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z]{4,}/g) || []) { let h = 0; for (const c of w) h = (h * 31 + c.charCodeAt(0)) >>> 0; v[h % 768] += 1; } return v; };
const emb = []; // { chave, texto, tarefa }
let semCota = new Set(); // chaves que respondem 429
let roteadorTexto = "";
const ctx = await abrirPerfil("o3c-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 }, indiceAuto: true });
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
  const chave = r.request().headers()["x-goog-api-key"] || "";
  if (u.includes(":embedContent")) {
    const texto = ((b.content || {}).parts || []).map((p) => p.text).join("");
    emb.push({ chave, texto, tarefa: b.taskType });
    if (semCota.has(chave)) return r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "quota" } }) });
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ embedding: { values: vetorDe(texto) } }) });
  }
  const sys = ((b.systemInstruction || {}).parts || []).map((p) => p.text).join("");
  const contents = b.contents || [];
  const ultimo = ((contents[contents.length - 1] || {}).parts || []).map((p) => p.text).join("");
  if (/ROTEADOR de comandos/.test(sys)) { roteadorTexto = sys + "\n" + ultimo; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ acao: null }) }] } }] }) }); }
  return r.fulfill({ status: 200, contentType: "text/event-stream", body: `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Resposta simulada." }] } }] })}\n\n` });
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);

// Biblioteca sintética: 130 materiais (o roteador via só 60), um deles do tópico estudado hoje; um resumo.
const prep = await p.evaluate(() => {
  const s = window.app.store, st = s.get();
  s.setConfig({ iaProvider: "gemini", iaKey: "chave-um", iaKeyReserva: "chave-dois", iaKeyTerceira: "chave-tres", iaModelo: "" });
  s.pararIndiceAuto();
  const t0 = st.topicos[0];
  const t1 = s.addTopico(st.disciplinas[0].id, "Tópico parado (sem estudo recente)", true);
  const pag = (n, txt) => Array.from({ length: n }, (_, i) => ({ n: i + 1, texto: `${txt} Página ${i + 1}. ` + "Texto de preenchimento sobre o assunto da aula, com frases suficientes para formar um trecho de busca. ".repeat(6) }));
  const ids = [];
  for (let i = 0; i < 130; i++) {
    const d = s.addDocumento({ topicoIds: [t1.id], titulo: `Material antigo ${String(i).padStart(3, "0")}`, texto: "", paginas: pag(3, `Aula ${i} de assunto geral.`) });
    d.criadoEm = "2026-01-15T12:00:00.000Z"; // importado há meses
    ids.push(d.id);
  }
  const quente = s.addDocumento({ topicoIds: [t0.id], titulo: "ZZ Material do tópico de hoje", texto: "", paginas: Array.from({ length: 4 }, (_, i) => ({ n: i + 1, texto: "A usucapião extraordinária exige posse mansa e pacífica por quinze anos, sem justo título nem boa-fé. ".repeat(3) + `Página ${i + 1}.` })) });
  s.registrarSessao ? s.registrarSessao({ topicoId: t0.id, tempoSeg: 1800 }) : null;
  const ses = (st.sessoes || []).some((x) => x.topicoId === t0.id);
  const r = s.addResumo ? s.addResumo({ topicoId: t0.id, titulo: "Resumo de posse", conteudoHTML: "<p>Posse é o exercício de fato de algum dos poderes inerentes à propriedade.</p>" }) : null;
  return { quente: quente.id, resumo: r && r.id, docs: s.get().documentos.length, ses, emb: (s.get().embeddings || {}).itens?.length || 0 };
});
ok("preparo: biblioteca sintética e sessão no tópico de hoje", prep.docs >= 131 && prep.ses && prep.emb === 0, JSON.stringify(prep));

// 1) Ligado na abertura: o automático existe sem ninguém apertar nada.
const ligou = await p.evaluate(() => { const s = window.app.store; s.iniciarIndiceAuto({ atrasoMs: 60000 }); const i = s.indiceAutoInfo(); s.pararIndiceAuto(); return i; });
ok("liga sozinho (sem «Atualizar índice»)", ligou.ligado, JSON.stringify(ligou));
// Rodadas de 40 trechos (a do app é de 300, ~3 min no ritmo de 90 por minuto).

// 2) Prioridade e tamanho da rodada.
await p.evaluate(() => window.app.navigate("documentos")); await p.waitForTimeout(600);
await p.locator(".buscas-summary").click(); await p.waitForTimeout(200);
await p.locator("#busca").click(); await p.keyboard.type("posse");
const focoAntes = await p.evaluate(() => ({ id: document.activeElement?.id || document.activeElement?.className, val: document.activeElement?.value }));
const antes = emb.length;
const r1 = await p.evaluate(() => window.app.store.indiceAutoRodada({ trechos: 40 }));
const usados1 = emb.length - antes;
ok("rodada: no máximo o tamanho da rodada", r1.motivo === "rodou" && usados1 > 0 && usados1 <= 40, JSON.stringify({ r1, usados1 }));
const focoDepois = await p.evaluate(() => ({ id: document.activeElement?.id || document.activeElement?.className, val: document.activeElement?.value }));
ok("rodada em segundo plano: quem digita não perde o foco nem o texto", focoAntes.id === "busca" && JSON.stringify(focoAntes) === JSON.stringify(focoDepois), JSON.stringify({ focoAntes, focoDepois }));
const ordem = emb.map((e) => e.texto);
const iResumo = ordem.findIndex((t) => /exerc[ií]cio de fato/.test(t)), iQuente = ordem.findIndex((t) => /usucapi[aã]o extraordin/.test(t)), iAntigo = ordem.findIndex((t) => /Aula \d+ de assunto geral/.test(t));
ok("prioridade: o resumo e o material do tópico estudado hoje vêm antes dos antigos", iResumo >= 0 && iQuente >= 0 && (iAntigo < 0 || (iResumo < iAntigo && iQuente < iAntigo)), JSON.stringify({ iResumo, iQuente, iAntigo }));
const idx = await p.evaluate(() => { const e = window.app.store.get().embeddings; const it = e.itens[0]; return { n: e.itens.length, v8: typeof it.v8 === "string", semVetor: !("vetor" in it), tam: it.v8.length }; });
ok("vetor guardado em 8 bits (sem a lista de números)", idx.v8 && idx.semVetor && idx.tam < 1100, JSON.stringify(idx));
ok("nada de aviso de cota na tela", !(await p.evaluate(() => /cota/i.test(document.body.innerText))));

// 3) A busca do chat usa o índice: a pergunta com outras palavras acha a usucapião.
const sem = await p.evaluate(async () => (await window.app.store.buscaSemantica("quinze anos de posse mansa sem justo título", { k: 3 })).map((x) => x.titulo));
ok("busca por significado acha o trecho pelo índice novo", sem.some((t) => /tópico de hoje/.test(t)), JSON.stringify(sem));

// 4) Status em Materiais: «X de Y», sem cota.
await p.evaluate(() => { window.app.store.iniciarIndiceAuto({ atrasoMs: 3600000 }); window.app.refresh(); }); await p.waitForTimeout(500);
await p.evaluate(() => { const d = document.querySelector(".buscas-card"); if (d) d.open = true; }); await p.waitForTimeout(200);
const status = await p.evaluate(() => document.querySelector(".sem-status")?.innerText || "");
ok("Materiais: «Busca por significado: X de Y … se preparam sozinhos»", /Busca por significado: \d+ de \d+ materiais prontos; os demais se preparam sozinhos/.test(status) && !/cota/i.test(status), status);
await p.screenshot({ path: `${OUT}/materiais-status-indice-1366.png` });
await p.evaluate(() => window.app.store.pararIndiceAuto());

// 5) Chave principal sem cota: segue pela segunda; principal e segunda sem cota: segue pela TERCEIRA.
semCota = new Set(["chave-um"]); let a0 = emb.length;
const r2 = await p.evaluate(() => window.app.store.indiceAutoRodada({ trechos: 10 }));
let novos = emb.slice(a0);
ok("principal sem cota: continua pela segunda chave", novos.some((e) => e.chave === "chave-dois") && r2.motivo === "rodou", JSON.stringify([...new Set(novos.map((e) => e.chave))]));
semCota = new Set(["chave-um", "chave-dois"]); a0 = emb.length;
const r3 = await p.evaluate(() => window.app.store.indiceAutoRodada({ trechos: 10 }));
novos = emb.slice(a0);
ok("principal e segunda sem cota: continua pela terceira", r3.motivo === "rodou" && novos.some((e) => e.chave === "chave-tres"), JSON.stringify({ m: r3.motivo, ch: [...new Set(novos.map((e) => e.chave))] }));

// 6) Todas sem cota: para até amanhã, calado; a rodada seguinte nem chama a IA.
semCota = new Set(["chave-um", "chave-dois", "chave-tres"]);
const nAntes = await p.evaluate(() => window.app.store.get().embeddings.itens.length);
const r4 = await p.evaluate(() => window.app.store.indiceAutoRodada({ trechos: 10 }));
a0 = emb.length;
const r5 = await p.evaluate(() => window.app.store.indiceAutoRodada({ trechos: 10 }));
ok("todas sem cota: para (motivo cota) e a seguinte espera o dia virar sem chamar a IA", r4.motivo === "cota" && r5.motivo === "cota-do-dia" && emb.length === a0, JSON.stringify({ r4: r4.motivo, r5: r5.motivo }));
const nDepois = await p.evaluate(() => window.app.store.get().embeddings.itens.length);
ok("o que já estava pronto continua no índice", nDepois >= nAntes, `${nAntes} → ${nDepois}`);
ok("nenhum aviso de erro na tela", !(await p.evaluate(() => document.querySelector(".toast.erro, .toast-erro"))));

// 7) Recarregar: o índice (em 8 bits) continua; o automático liga de novo.
semCota = new Set();
await p.waitForTimeout(1500); // a gravação é adiada (250 ms) e encadeada
await p.reload(); await p.waitForTimeout(3000);
const depois = await p.evaluate(() => { const e = window.app.store.get().embeddings; return { n: e.itens.length, v8: e.itens.every((it) => typeof it.v8 === "string" || Array.isArray(it.vetor)), ligado: window.app.store.indiceAutoInfo().ligado }; });
ok("depois de recarregar: o índice continua e o automático liga", depois.n === nDepois && depois.v8 && depois.ligado, JSON.stringify(depois));
await p.evaluate(() => window.app.store.pararIndiceAuto());

// 8) A3: o roteador recebe TODOS os materiais (o 130º inclusive).
await p.evaluate(() => { document.getElementById("chat-fab").click(); });
await p.waitForTimeout(300);
await p.locator("#chat-in").fill("Crie 5 flashcards do Material antigo 129"); await p.keyboard.press("Enter");
await p.waitForTimeout(2500);
ok("roteador vê todos os materiais (antes, só os 60 primeiros)", /Material antigo 129/.test(roteadorTexto) && /Material antigo 070/.test(roteadorTexto), String(roteadorTexto.length));

ok("sem erro de página", !erros.length, erros.join(" | "));
fs.writeFileSync(path.join(OUT, "resultado.txt"), res.join("\n"));
console.log(`\n${res.filter((l) => l.startsWith("OK")).length} OK, ${res.filter((l) => l.startsWith("FALHA")).length} FALHA`);
await ctx.close();
