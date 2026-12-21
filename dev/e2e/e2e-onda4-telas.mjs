// Onda 4, telas. IA simulada.
//  - Revisão do tópico: a avaliação da recordação aparece logo; a segunda leitura confere em seguida e, achando erro
//    de certeza alta, mostra «A segunda leitura da IA discorda» (mesma peça da conversa); sem erro, «conferidos».
//  - Gerar questões de um material que só tem questões de prova: o app gera pelo tema e o aviso diz isso.
// node dev/e2e/e2e-onda4-telas.mjs <saida>
import { abrirPerfil } from "./perfil.mjs"; import { popular } from "./popular.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-onda4-telas"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

let revisorAcha = true; const corpos = [];
const AVAL = "**O que você acertou**\nO prazo geral de dez anos (art. 205).\n\n**Corrigir**\n* A usucapião de bem público não é admitida: arts. 183, § 3º, e 191, § 3º, da Constituição e Súmula 340 do STF.";
const QS = [
  ["Comprador de cavalo com doença congênita oculta descobre o defeito após a entrega. Qual a consequência?", ["Pode redibir o contrato ou pedir abatimento do preço", "Perde o direito porque o risco passou com a tradição", "Só pode exigir perdas e danos sem desfazer a venda", "Precisa provar dolo do vendedor para qualquer pedido"]],
  ["Qual o prazo decadencial para reclamar de vício redibitório em bem imóvel, se o adquirente não estava na posse?", ["Um ano, contado da entrega efetiva", "Trinta dias, contados da assinatura", "Cinco anos, contados do registro", "Noventa dias, contados da escritura"]],
  ["O vendedor que conhecia o vício oculto da coisa responde por quê, além da restituição do valor?", ["Perdas e danos, por ter agido de má-fé", "Multa penal fixada pelo juiz criminal", "Juros dobrados por força do contrato", "Nada mais, pois a restituição basta sempre"]],
  ["Em contrato de doação onerosa, cabe a garantia por vício redibitório?", ["Sim, a lei a estende às doações onerosas", "Não, doação nunca admite essa garantia", "Só quando houver cláusula expressa de garantia", "Apenas se o donatário for consumidor final"]],
];
const q = (i) => ({ enunciado: QS[i][0], alternativas: QS[i][1], correta: 0, justificativa: "Arts. 441 a 446 do Código Civil." });
const ctx = await abrirPerfil("o4t-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  const b = r.request().postData() || ""; corpos.push(b);
  let text;
  if (/revisor jurídico/.test(b)) text = JSON.stringify({ erros: revisorAcha ? [{ trecho: "191, § 3º", certo: "É o art. 191, **parágrafo único**, da Constituição (o § 3º é do art. 183).", certeza: "alta" }] : [] });
  else if (/professor revisor/.test(b)) text = JSON.stringify({ pareceres: [] });
  else if (/O QUE O ALUNO LEMBROU/.test(b)) text = AVAL;
  else text = JSON.stringify({ questoes: [q(0), q(1), q(2), q(3)] });
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] }) });
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2000); await popular(p);
const ids = await p.evaluate(() => {
  const s = window.app.store;
  s.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa", iaKeyReserva: "", iaModelo: "" });
  const d = s.addDisciplina("Direito Civil", true);
  const tp = s.addTopico(d.id, "Prescrição e decadência", true), tq = s.addTopico(d.id, "Vícios redibitórios", true);
  s.addDocumento({ topicoIds: [tp.id], titulo: "Apostila — Prescrição", texto: "A prescrição atinge a pretensão (art. 189). O prazo geral é de dez anos (art. 205). A reparação civil prescreve em três anos (art. 206, § 3º, V). A interrupção só ocorre uma vez (art. 202)." });
  const so = s.addDocumento({ topicoIds: [tq.id], titulo: "Lista de exercícios — Vícios", texto: Array.from({ length: 4 }, (_, i) => `Questão ${i + 1}\n(Prova 2024) Sobre vícios redibitórios, assinale a correta.\nA) SEGREDO alternativa A ${i}\nB) SEGREDO alternativa B ${i}\nC) SEGREDO alternativa C ${i}\nD) SEGREDO alternativa D ${i}\nGabarito: A`).join("\n\n") });
  return { tp: tp.id, tq: tq.id, so: so.id };
});

// 1) Revisão do tópico: avaliação + segunda leitura.
const avaliar = async () => {
  await p.evaluate((tp) => window.app.navigate("revtopico", { topicoId: tp }), ids.tp); await p.waitForTimeout(500);
  await p.click('[data-action="modo-escrever"]').catch(() => {});
  await p.fill("#revtop-braindump", "A prescrição extingue o direito. Prazo geral de dez anos. Usucapião de bem público após quinze anos.");
  await p.click('[data-action="avaliar-ia"]');
  await p.waitForSelector(".revtop-feedback-corpo", { timeout: 10000 });
  await p.waitForFunction(() => { const c = document.querySelector(".revtop-feedback .pr-msg-conf"); return c && !c.classList.contains("is-conf"); }, null, { timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(300);
  return p.evaluate(() => { const c = document.querySelector(".revtop-feedback .pr-msg-conf"); return { aval: !!document.querySelector(".revtop-feedback-corpo")?.textContent.includes("dez anos"), conf: c ? c.className : "", txt: c ? c.innerText.replace(/\s+/g, " ") : "" }; });
};
let x = await avaliar();
ok("revisão do tópico: a avaliação aparece e a segunda leitura discorda do que está errado", x.aval && /is-alerta/.test(x.conf) && /segunda leitura da IA discorda/.test(x.txt) && /parágrafo único/.test(x.txt), JSON.stringify(x));
ok("a segunda leitura recebeu o material do tópico e a avaliação", corpos.some((c) => /revisor jurídico/.test(c) && /art\. 205/.test(c) && /191, § 3º/.test(c)));
for (const [w, h] of [[1366, 860], [390, 844]]) for (const tema of ["claro", "escuro"]) {
  await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector(".revtop-feedback")?.scrollIntoView({ block: "start" })); await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(OUT, `onda4-recall-discorda-${w}-${tema}.png`) });
}
await p.setViewportSize({ width: 1366, height: 860 }); await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));
revisorAcha = false;
x = await avaliar();
ok("sem erro: «Fundamentos conferidos por uma segunda leitura da IA»", /is-ok/.test(x.conf) && /conferidos/.test(x.txt), JSON.stringify(x));
await p.evaluate(() => document.querySelector(".revtop-feedback")?.scrollIntoView({ block: "start" })); await p.waitForTimeout(200);
await p.screenshot({ path: path.join(OUT, "onda4-recall-conferido-1366-claro.png") });

// 2) Material só com questões de prova: gera pelo tema, pelo seletor.
const c0 = corpos.length;
await p.evaluate(async (so) => { document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()); const m = await import("/src/screens/seletor-escopo.js"); window.app.navigate("documentos"); m.abrirSeletorEscopo(window.app, { tipo: "questoes", docId: so }); }, ids.so);
await p.waitForSelector('[data-se="gerar"]'); await p.waitForTimeout(300);
await p.click('[data-se="gerar"]');
await p.waitForFunction(() => [...document.querySelectorAll("#toasts .toast")].some((t) => /pelo tema/.test(t.textContent)) || document.querySelector(".fc-decisao"), null, { timeout: 30000 }).catch(() => {});
if (await p.locator(".fc-decisao").count()) { await p.click('.fc-decisao [data-v="criar"]').catch(() => {}); await p.waitForFunction(() => [...document.querySelectorAll("#toasts .toast")].some((t) => /pelo tema/.test(t.textContent)), null, { timeout: 15000 }).catch(() => {}); }
const toastTxt = await p.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((t) => t.textContent.replace(/\s+/g, " ")).find((t) => /pelo tema/.test(t)) || "");
const novos = corpos.slice(c0);
ok("só questões de prova: gera pelo tema e o aviso explica", /Gerei [3-9] questões sobre “Vícios redibitórios”/.test(toastTxt) && /elaborou pelo tema/.test(toastTxt), toastTxt);
ok("nada da prova foi à IA", novos.length > 0 && !novos.some((c) => /SEGREDO/.test(c)) && novos.some((c) => /Tema: Vícios redibitórios/.test(c)), String(novos.length));
for (const [w, h] of [[1366, 860], [390, 844]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, `onda4-so-prova-toast-${w}.png`) }); }
ok("sem erro de JavaScript", !erros.length, erros.join(" | "));
await ctx.close();
console.log(`\n${res.filter((l) => l.startsWith("OK")).length} OK, ${res.filter((l) => l.startsWith("FALHA")).length} FALHA`);
process.exit(res.some((l) => l.startsWith("FALHA")) ? 1 : 0);
