// Frente 76: Lei Seca — leis do edital, retirar artigos e apagar a lei.
// - Importar abre em «Do edital»: uma linha por lei, com o recorte cobrado; «Trazer» importa só o recorte;
// - fonte que falha tenta de novo sozinha e, se não der, mostra o erro na linha e segue para a próxima;
// - Completar com «Lei inteira» traz só o que falta; Desfazer desfaz a importação;
// - retirar 1 artigo, vários (por intervalo) e apagar a lei, sempre com Desfazer que devolve grifo e lido;
// - o que foi retirado não volta como «novo» no Conferir atualização; «Art. 1.003» não vira «Art. 1º».
// As fontes são simuladas (nada sai para a internet). Uso: node dev/e2e/e2e-leis-edital-76.mjs [pastaCapturas]
import fs from "node:fs";
import path from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420";
const SAIDA = process.argv[2] || "";
if (SAIDA) fs.mkdirSync(SAIDA, { recursive: true });
let falhas = 0, total = 0;
const ok = (n, c, x = "") => { total++; if (!c) falhas++; console.log(`${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`); };
const mil = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ".");
const lei = (n, extra = "") => `<html><head><meta charset="utf-8"></head><body><p>LEI DE TESTE</p>${Array.from({ length: n }, (_, k) => `<p>Art. ${mil(k + 1)}${k < 9 ? "º" : "."} Texto do dispositivo número ${k + 1}, com prazo de quinze dias.</p>`).join("")}${extra}<p>Brasília, 1º de janeiro de 2015; 194º da Independência.</p><p>FULANO DE TAL</p></body></html>`;
const fonte = (u, pedidos) => {
  pedidos.push(u);
  if (/l13105/.test(u)) return { body: lei(1072) };
  if (/l12153/.test(u)) return { status: 503, body: "" };
  if (/find\/196070/.test(u)) return { json: { nuNorma: 850, nuAno: 2021, deNormaHtml: "<p>Compilada</p><p>CAPÍTULO I</p><p>DO TELETRABALHO</p><p>Art. 1º. Entende-se por teletrabalho.</p><p>DAS DISPOSIÇÕES FINAIS</p><p>Art. 2º. Vigora hoje.</p><p>Original</p><p>Art. 1º. Texto antigo.</p>" } };
  if (/l11340/.test(u)) return { body: lei(46).replace("LEI DE TESTE", "LEI Nº 11.340, DE 7 DE AGOSTO DE 2006.") };
  if (/l8245compilado/.test(u)) return { body: lei(90).replace("LEI DE TESTE", "LEI Nº 8.245, DE 18 DE OUTUBRO DE 1991") };
  if (/l8245\.htm/.test(u)) return { body: lei(10).replace("LEI DE TESTE", "LEI Nº 9.999, DE 1 DE MARÇO DE 1999") };
  return { body: lei(400) };
};
const esperar = (p, ms) => p.waitForTimeout(ms);
const arts = (p, norma) => p.evaluate((n) => window.app.store.get().indicacoes.filter((i) => i.tipo === "lei" && i.referencia.endsWith(", " + n)).map((i) => i.referencia.split(",")[0]), norma);

await Promise.all([{ w: 1366, h: 900, tema: "claro", n: "d-claro" }, { w: 390, h: 844, tema: "escuro", n: "cel-escuro" }].map(async (cfg) => {
  const movel = cfg.w <= 560, T = (s) => `[${cfg.n}] ${s}`;
  const pedidos = [];
  const ctx = await abrirPerfil("f76-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => {
    const u = r.request().url();
    if (u.includes("/v1/fontes")) { const f = fonte(decodeURIComponent(u.split("u=")[1]), pedidos); return r.fulfill({ status: f.status || 200, contentType: f.json ? "application/json" : "text/html; charset=utf-8", body: f.json ? JSON.stringify(f.json) : f.body }); }
    return u.startsWith(APP) || /^(data|blob):/.test(u) ? r.continue() : r.abort();
  });
  const p = ctx.pages()[0]; p.setDefaultTimeout(10000); const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500); await popular(p);
  await p.evaluate((tema) => window.app.store.setConfig({ tema }), cfg.tema);
  const foto = async (nome) => { if (SAIDA) await p.screenshot({ path: path.join(SAIDA, `${cfg.n}-${nome}.png`) }); };
  await p.evaluate(() => window.app.navigate("leiseca")); await esperar(p, 900);
  const importar = async () => { await p.locator('[data-action="importar"], [data-action="importar-lei"]').first().click(); await esperar(p, 500); };
  // Edital de magistratura (genérico): a lista sai do que o ALUNO cadastrou, não de um concurso fixo.
  await p.evaluate(() => {
    const st = window.app.store, d = (n) => st.get().disciplinas.find((x) => x.nome === n).id;
    st.addTopico(d("Direito Penal"), "Lei Maria da Penha (Lei nº 11.340/2006), artigos 1º a 7º e 22", true);
    st.addTopico(d("Direito Civil"), "Locação: Lei nº 8.245, de 18 de outubro de 1991", true);
    const amb = st.addDisciplina("Direito Ambiental", true); st.addTopico(amb.id, "Política estadual: Lei Estadual nº 9.509/97, arts. 1 a 3", true);
    st.setConfig({});
  });
  await importar();
  const nomesL = () => p.locator(".le-linha .le-nome").evaluateAll((x) => x.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
  const meus = await nomesL(), secoes = await p.locator(".le-grupo-h").allTextContents();
  ok(T("a lista sai do edital do aluno"), meus.some((x) => /Maria da Penha/.test(x)) && meus.some((x) => /Inquilinato/.test(x)) && !meus.some((x) => /Regimento|Corregedoria|10\.261/.test(x)), meus.join(" | "));
  ok(T("códigos não citados ficam à parte, como sugestão"), secoes.at(-1) === "Sugeridas pelas disciplinas" && await p.locator(".le-grupo").last().locator(".le-linha").count() === 4, secoes.join(" | "));
  ok(T("o botão geral conta só as citadas que têm fonte"), /Trazer as 2 que faltam/.test(await p.locator('[data-action="le-todas"]').textContent()));
  await foto("meu-edital");
  await p.locator('[data-action="le-todas"]').click();
  await p.waitForFunction(() => { const c = window.app.store.contarArtigosPorNorma(); return c.get("Lei 11.340/2006") && c.get("Lei 8.245/1991"); }, null, { timeout: 30000 }).catch(() => {});
  const mp = await arts(p, "Lei 11.340/2006"), inq = await arts(p, "Lei 8.245/1991");
  ok(T("lei fora do catálogo: acha o endereço, confere que é ela e traz o recorte"), mp.length === 8 && mp.includes("Art. 22") && inq.length === 90, `${mp.length} ${inq.length}`);
  ok(T("página de OUTRA lei no primeiro endereço é recusada"), pedidos.some((u) => /l8245\.htm/.test(u)) && pedidos.some((u) => /l8245compilado\.htm/.test(u)));
  const discOk = await p.evaluate(() => { const s = window.app.store.get(); const i = s.indicacoes.find((x) => /11\.340/.test(x.referencia)); return (s.disciplinas.find((d) => d.id === i.disciplinaId) || {}).nome; });
  ok(T("entra na disciplina que a cita"), discOk === "Direito Penal", String(discOk));
  await p.locator('[data-action="le-colar"]').click(); await esperar(p, 300);
  ok(T("lei estadual sem fonte: leva ao colar com nome e artigos prontos"), await p.locator("#imp-norma").inputValue() === "Lei 9.509/1997" && await p.locator("#imp-intervalo").inputValue() === "1-3");
  await foto("colar");
  // Texto colado não herda o link de outra lei escolhida antes em «Outras leis», nem a disciplina vaza para lá.
  await p.locator('[data-imp-aba="planalto"]').click(); await esperar(p, 200);
  ok(T("disciplina do colar não vaza para «Outras leis»"), await p.locator("#imp-disc").inputValue() === "");
  await p.locator("#imp-cat").selectOption({ index: 1 }); await p.locator('[data-imp-aba="colar"]').click(); await esperar(p, 200);
  ok(T("nome de «Outras leis» não vaza para «Colar o texto»"), await p.locator("#imp-norma").inputValue() === "");
  await p.fill("#imp-norma", "Lei 9.509/1997"); await p.fill("#imp-html", "Art. 1º Primeiro dispositivo.\nArt. 2º Segundo dispositivo.\nArt. 3º Terceiro dispositivo.");
  await p.locator('[data-action="imp-preparar"]').click(); await esperar(p, 700); await p.locator('[data-action="imp-gravar"]').click(); await esperar(p, 700);
  const colada = await p.evaluate(() => window.app.store.get().indicacoes.filter((i) => /9\.509/.test(i.referencia)).map((i) => i.fonteUrl));
  ok(T("lei colada entra sem o link de outra lei"), colada.length === 3 && colada.every((u) => !u), JSON.stringify(colada));
  await importar();
  await p.locator('[data-imp-aba="edital"]').click(); await esperar(p, 200);
  await p.locator('[data-action="le-lista"][data-v="tjsp"]').click(); await esperar(p, 200);
  const linhas = await p.locator(".le-linha").count();
  ok(T("lista pronta do escrevente, uma linha por lei"), linhas === 14 && await p.locator('[data-imp-aba="edital"].on').count() === 1, String(linhas));
  await foto("edital");
  const vaza = await p.evaluate(() => { const c = document.querySelector(".mm-corpo"); return c.scrollWidth - c.clientWidth; });
  ok(T("sem rolagem lateral na janela"), vaza <= 1, String(vaza));
  const trazer = (n) => p.locator(`[data-action="le-trazer"][data-nome="${n}"]`).click();
  await trazer("CPC"); await p.waitForSelector(".le-sit.is-ok", { timeout: 30000 });
  let a = await arts(p, "CPC");
  ok(T("CPC: só o recorte, com os artigos de milhar"), a.length === 372 && a.includes("Art. 1.003") && !a.includes("Art. 1º") && !a.includes("Art. 1.027"), `${a.length}`);
  await p.locator('#le-recorte').uncheck(); await trazer("CPC");
  await p.waitForFunction(() => window.app.store.contarArtigosPorNorma().get("CPC") === 1072, null, { timeout: 30000 }).catch(() => {});
  a = await arts(p, "CPC");
  ok(T("Completar com a lei inteira traz só o que falta"), a.length === 1072 && new Set(a).size === 1072, String(a.length));
  await p.locator(".toast-acao").last().click(); await esperar(p, 500);
  ok(T("Desfazer a importação tira só o que ela trouxe"), (await arts(p, "CPC")).length === 372);
  await p.locator("#le-recorte").focus(); await p.keyboard.press("Space"); await esperar(p, 200);
  ok(T("interruptor pelo teclado muda e mantém o foco"), await p.evaluate(() => document.activeElement?.id === "le-recorte" && document.activeElement.checked));
  const antes = pedidos.length;
  await trazer("Lei 12.153/2009"); await p.waitForSelector(".le-sit.is-erro", { timeout: 30000 });
  ok(T("fonte fora do ar: insiste 3 vezes e avisa na linha"), pedidos.length - antes === 3 && /503/.test(await p.locator(".le-sit.is-erro").textContent()), String(pedidos.length - antes));
  await trazer("Res. TJSP 850/2021"); await p.waitForFunction(() => window.app.store.contarArtigosPorNorma().get("Res. TJSP 850/2021"), null, { timeout: 15000 });
  const res = await p.evaluate(() => window.app.store.get().indicacoes.filter((i) => /850\/2021/.test(i.referencia)).map((i) => [i.referencia, i.texto, (i.estrutura || []).map((e) => e.rotulo).join(">")]));
  ok(T("Resolução: só a versão compilada, com os títulos"), res.length === 2 && !res.some((x) => /antigo/.test(x[1])) && /Das disposi/i.test(res[1][2]), JSON.stringify(res));
  await foto("edital-depois");
  await p.locator('[data-imp-aba="planalto"]').click(); await esperar(p, 200); await foto("outras-leis");
  await p.keyboard.press("Escape"); await esperar(p, 500);

  // Retirar pelo cartão da biblioteca
  const alvo = await p.evaluate(() => { const s = window.app.store, i = s.get().indicacoes.find((x) => x.referencia === "Art. 150, CPC"); s.marcarLidosIds([i.id], true); return i.id; });
  await esperar(p, 300);
  const mais = p.locator(".lb-cel", { hasText: "Processo Civil" }).locator(".lb-mais > summary");
  await mais.click(); await esperar(p, 250); await foto("cartao-menu");
  const cabe = await p.evaluate(() => { const r = document.querySelector(".lb-mais[open] .ls-mais-pop").getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + 20); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && !!e.closest(".lb-mais"); });
  ok(T("menu do cartão inteiro na tela e por cima"), cabe);
  await p.locator('.lb-mais[open] [data-action="lei-retirar"]').click(); await esperar(p, 500);
  await p.fill("#ret-busca", "150"); await esperar(p, 200);
  ok(T("busca por número acha só o artigo"), await p.locator(".ret-lista li:not([hidden])").count() === 1);
  await p.locator(".ret-lista li:not([hidden]) .ret-it").click();
  const vistos = () => p.locator(".ret-it:visible").count();
  await p.fill("#ret-busca", "188 até 190"); await esperar(p, 150); const v1 = await vistos();
  await p.fill("#ret-busca", "arts. 188 ao 190"); await esperar(p, 150);
  ok(T("busca aceita «188 até 190» e «188 ao 190»"), v1 === 3 && await vistos() === 3, `${v1}`);
  await p.fill("#ret-busca", "188-190, 1.003"); await esperar(p, 200); await p.click("#ret-todos"); await esperar(p, 100); await foto("retirar");
  ok(T("botão diz quantos saem"), /Retirar 5 artigos/.test(await p.locator("#ret-ok").textContent()), await p.locator("#ret-ok").textContent());
  await p.click("#ret-ok"); await esperar(p, 300);
  ok(T("avisa o que vai junto quando há marca do aluno"), /marcação de lido/.test(await p.locator(".modal").last().textContent()));
  await p.locator('.modal [data-c="ok"]').click(); await esperar(p, 700);
  a = await arts(p, "CPC");
  ok(T("retirou os 5"), a.length === 367 && !a.includes("Art. 150") && !a.includes("Art. 1.003"), String(a.length));
  const comp = await p.evaluate(async () => { const r = await window.app.store.compararLeiComFonte({ norma: "CPC", url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13105.htm" }); return [r.alterados.length, r.novos.length, r.deFora]; });
  ok(T("Conferir atualização não traz de volta o que foi retirado nem o que ficou fora do recorte"), comp[0] === 0 && comp[1] === 0 && comp[2] === 705, JSON.stringify(comp));
  await p.locator(".toast-acao").last().click(); await esperar(p, 600);
  const volta = await p.evaluate((id) => { const s = window.app.store.get(); const i = s.indicacoes.find((x) => x.id === id); return { n: s.indicacoes.filter((x) => x.referencia.endsWith(", CPC")).length, lido: !!(i && i.lido) }; }, alvo);
  ok(T("Desfazer devolve os 5, com o lido"), volta.n === 372 && volta.lido, JSON.stringify(volta));

  // Auditoria: «Completar» respeita o que foi retirado; trocar de concurso no meio não grava; o treino fica.
  const aud = await p.evaluate(async () => {
    const st = window.app.store, u = "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13105.htm";
    const id = st.get().indicacoes.find((x) => x.referencia === "Art. 190, CPC").id;
    const d = st.removerIndicacoes([id]);
    const r = await st.trazerLei({ url: u, norma: "CPC", edital: { artigos: "188-190" } });
    const semEle = !st.get().indicacoes.some((x) => x.referencia === "Art. 190, CPC");
    st.desfazerIndicacoes(d);
    const antes = st.get().perfilAtivo;
    const pend = st.trazerLei({ url: "https://www.planalto.gov.br/ccivil_03/leis/l9784.htm", norma: "Lei 9.784/1999" }).then(() => "gravou", (e) => e.code);
    st.criarPerfil("Outro concurso"); const fim = await pend, vazou = st.get().indicacoes.filter((x) => /9\.784/.test(x.referencia)).length, outro = st.get().perfilAtivo;
    const undo = st.desfazerIndicacoes(d); if (antes) st.trocarPerfil(antes);
    return { ret: r.retirados, n: r.n, semEle, voltou: st.get().indicacoes.some((x) => x.referencia === "Art. 190, CPC"), fim, vazou, undo, trocou: outro !== antes, resta: (st.get().config.leiRetirada || {}).CPC || null };
  });
  await p.evaluate(() => window.app.navigate("leiseca")); await esperar(p, 700);
  ok(T("Completar não traz de volta o retirado; desfazer devolve"), aud.ret === 1 && aud.n === 0 && aud.semEle && aud.voltou && !aud.resta, JSON.stringify({ ...aud, resta: aud.resta && aud.resta.length }));
  ok(T("trocar de concurso no meio da busca não grava no outro"), aud.trocou && aud.fim === "CONCURSO" && aud.vazou === 0 && aud.undo === false);

  // Um só, pelo ⋯ do artigo, e a lei inteira pelo ⋯ do leitor
  await p.locator(".lb-card", { hasText: "Processo Civil" }).click(); await esperar(p, 1200);
  await p.evaluate(() => document.querySelector('.ler-art [data-action="remover"]').click()); await esperar(p, 500);
  ok(T("retirar um artigo pelo ⋯ dele"), (await arts(p, "CPC")).length === 371);
  await p.locator(".toast-acao").last().click(); await esperar(p, 500);
  ok(T("e desfazer"), (await arts(p, "CPC")).length === 372);
  // Com anotação, o mesmo botão pergunta antes; cancelar não tira nada.
  await p.evaluate(() => { const b = document.querySelector('.ler-art [data-action="remover"]'); window.app.store.get().indicacoes.find((i) => i.id === b.dataset.id).observacao = "minha nota"; b.click(); }); await esperar(p, 400);
  ok(T("retirar artigo anotado pergunta antes"), /anota/i.test(await p.locator(".modal").last().innerText()) && (await arts(p, "CPC")).length === 372);
  await p.keyboard.press("Escape"); await esperar(p, 400);
  ok(T("cancelar mantém o artigo e a anotação"), (await arts(p, "CPC")).length === 372 && await p.evaluate(() => window.app.store.get().indicacoes.some((i) => i.observacao === "minha nota")));
  await p.evaluate(() => document.querySelector(".ler-mais-tool > summary").click()); await esperar(p, 200); await esperar(p, 250);
  await foto("leitor-menu");
  const menuOk = await p.evaluate(() => { const m = document.querySelector(".ler-mais-tool[open] .ler-mais-menu:has([data-action=lei-apagar])"), r = m.getBoundingClientRect(), b = m.querySelector('[data-action="lei-apagar"]').getBoundingClientRect(); return { dentro: r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, apagar: b.bottom <= r.bottom + 1 && !!document.elementFromPoint(b.left + 40, b.top + b.height / 2)?.closest('[data-action="lei-apagar"]') && [...m.children].at(-1).getBoundingClientRect().bottom <= r.bottom + 1 && !!document.elementFromPoint(r.left + 40, r.bottom - 14)?.closest(".ler-mais-menu"), r: [r.top | 0, r.bottom | 0, b.bottom | 0] }; });
  ok(T("⋯ da lei: cabe na tela, com «Apagar» à vista"), menuOk.dentro && menuOk.apagar, JSON.stringify(menuOk));
  await p.evaluate(() => document.querySelector('.ler-mais-tool [data-action="lei-apagar"]').click()); await esperar(p, 400); await foto("apagar");
  await p.locator('.modal [data-c="ok"]').click(); await esperar(p, 700);
  ok(T("apagar a lei tira tudo e volta para Minhas leis"), (await arts(p, "CPC")).length === 0 && await p.locator(".lei-biblioteca").count() === 1);
  ok(T("e as outras leis ficam"), (await arts(p, "Res. TJSP 850/2021")).length === 2);
  await p.locator(".toast-acao").last().click(); await esperar(p, 600);
  ok(T("Desfazer devolve a lei"), (await arts(p, "CPC")).length === 372);
  await foto("biblioteca");
  ok(T("sem erros de página"), !erros.length, erros[0] || "");
  await ctx.close();
}));
console.log(`\n${total - falhas}/${total} OK`); process.exit(falhas ? 1 : 0);
