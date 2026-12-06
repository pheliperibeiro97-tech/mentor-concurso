// Ponta a ponta v0.24l: leitura honesta de PDF escaneado/misto, imagens (soltas e embutidas),
// cota, interrupção, «ler as que faltaram» e cobertura do resumo. IA SIMULADA (rota interceptada).
// node e2e-leitura.mjs <saida>
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { fileURLToPath } from "node:url";
const AQUI_E2E = path.dirname(fileURLToPath(import.meta.url));
const PEQ = path.resolve(AQUI_E2E, "..", "fixtures-office"); const GER = path.join(PEQ, ".gerados");
const fx = (n) => (fs.existsSync(path.join(PEQ, n)) ? path.join(PEQ, n) : path.join(GER, n));
const CANAL = process.env.E2E_CANAL || "msedge"; // «chromium» no Linux/CI
const APP = process.env.E2E_APP || "http://localhost:1420";

const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });

const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
let modo = "ok", visoes = 0, okAntesDaCota = 0, atraso = 0, resumos = 0, corpos = [];
async function abrir({ comChave, w = 1366, tema = "claro" }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "le-"));
  const movel = w <= 560;
  const ctx = await chromium.launchPersistentContext(dir, { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: movel ? 844 : 860 }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith("https://generativelanguage.googleapis.com/")) {
      const corpo = r.request().postData() || "";
      const visao = /inline_?[dD]ata/.test(corpo);
      if (visao) {
        visoes++;
        if (atraso) await new Promise((ok2) => setTimeout(ok2, atraso));
        const cota = modo === "cota" || (modo === "cotaDepois" && visoes > okAntesDaCota);
        if (cota) return r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { code: 429, message: "Resource has been exhausted (e.g. check quota).", status: "RESOURCE_EXHAUSTED" } }) });
        return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: `Texto lido pela IA, pedido ${visoes}: prescrição e decadência.` }] } }] }) });
      }
      resumos++; corpos.push(corpo);
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: "<h3>Resumo</h3><p>Prazo geral de 10 anos.</p>" }] } }] }) });
    }
    return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p); await p.reload(); await p.waitForTimeout(2500);
  await p.evaluate(({ comChave, tema }) => window.app.store.setConfig(comChave ? { iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", tema, mentorPlano: null } : { iaProvider: "", iaKey: "", tema, mentorPlano: null }), { comChave, tema });
  await p.waitForTimeout(500);
  await p.evaluate(() => window.app.navigate("documentos")); await p.waitForTimeout(1100);
  await p.locator('[data-action="gerar-varias"]').first().click(); await p.waitForTimeout(900);
  await p.locator('[data-se="modo"][data-v="varias"]').click().catch(() => {}); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelectorAll('.vf-item input[data-se="fonte"]:checked').forEach((i) => i.click()));
  return { ctx, p, erros, dir };
}
const fechar = async (a) => { await a.ctx.close(); fs.rmSync(a.dir, { recursive: true, force: true }); };
const anexar = async (p, arqs) => { await p.locator('[data-se="arquivos"]').setInputFiles(arqs); await p.waitForTimeout(300); await p.waitForFunction(() => !document.querySelector(".vf-lendo"), null, { timeout: 240000 }); await p.waitForTimeout(400); };
const linha = (p, nome) => p.evaluate((nome) => { const it = [...document.querySelectorAll(".vf-item")].find((x) => x.querySelector(".escolha-item-txt").childNodes[0].textContent === nome); return it ? { sub: it.querySelector(".escolha-item-desc").textContent, av: [...it.querySelectorAll(".vf-aviso")].map((v) => v.textContent.trim()), reler: [...it.querySelectorAll("[data-se=reler]")].map((b) => b.textContent.trim()), marcado: it.querySelector("input").checked } : null; }, nome);
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((t) => t.textContent.trim()));
const limpaToasts = (p) => p.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()));
const fonte = (p, nome) => p.evaluate((nome) => { const st = window.app.store.get(); return null; }, nome);

// ============ 1) SEM CHAVE ============
{
  const a = await abrir({ comChave: false }); const p = a.p;
  await anexar(p, [fx("anotacao.jpg"), fx("escaneado.pdf"), fx("misto.pdf"), fx("aula-imagens.pptx")]);
  const t = await toasts(p);
  ok("sem chave: imagem RECUSADA com o motivo (não vira lixo)", t.some((x) => /anotacao\.jpg: Imagens precisam de IA/.test(x)) && !(await linha(p, "anotacao.jpg")), t.join(" ¶ ").slice(0, 300));
  ok("sem chave: PDF só escaneado recusado com o motivo", t.some((x) => /escaneado\.pdf: .*PDF escaneado.*sem IA/.test(x)) && !(await linha(p, "escaneado.pdf")));
  const m = await linha(p, "misto.pdf");
  ok("sem chave: PDF misto entra com a cobertura REAL (2 de 5) e diz o que não leu", m && /2 de 5 páginas/.test(m.sub) && m.av.some((x) => /^Lidas 2 de 5 páginas \(2 pelo texto do PDF\)\.$/.test(x)) && m.av.some((x) => /^NÃO lidas: p\. 3 a 5 \(são escaneadas/.test(x)) && !m.reler.length, JSON.stringify(m));
  const pp = await linha(p, "aula-imagens.pptx");
  ok("sem chave: imagens do pptx ditas como não lidas (pede IA)", pp && pp.av.some((x) => /image[mn]s? não lidas? \(slide 2\).*conecte/.test(x)) && pp.av.some((x) => /repetida em 3 lugares/.test(x)), JSON.stringify(pp && pp.av));
  await limpaToasts(p);
  await p.evaluate(() => { const g = [...document.querySelectorAll(".vf-grupo")].find((x) => /Arquivos do computador/.test(x.textContent)); g && g.scrollIntoView({ block: "start" }); }); await p.waitForTimeout(200);
  await p.screenshot({ path: `${OUT}/leitura-sem-chave-1366-claro.png` });
  ok("sem chave: sem erros de JavaScript", !a.erros.length, a.erros.join(" | "));
  await fechar(a);
}

// ============ 2) COM IA: tudo lido, página a página ============
for (const [w, tema] of [[1366, "claro"], [1366, "escuro"], [390, "claro"], [390, "escuro"]]) {
  modo = "ok"; visoes = 0; atraso = 0;
  const principal = w === 1366 && tema === "claro"; const suf = `${w}-${tema}`;
  const a = await abrir({ comChave: true, w, tema }); const p = a.p;
  const arqs = principal ? ["anotacao.jpg", "misto.pdf", "escaneado-grande.pdf", "aula-imagens.pptx"] : ["anotacao.jpg", "misto.pdf", "aula-imagens.pptx"];
  await anexar(p, arqs.map((n) => fx(n)));
  const im = await linha(p, "anotacao.jpg");
  const m = await linha(p, "misto.pdf");
  const pp = await linha(p, "aula-imagens.pptx");
  if (principal) {
    ok("IA: imagem solta lida, marcada como lida pela IA", im && /texto lido pela IA/.test(im.sub), JSON.stringify(im));
    ok("IA: PDF misto: todas as 5 (2 pelo texto, 3 pela IA) e figura da p. 2 avisada com botão", m && m.av.some((x) => /^Lidas todas as 5 páginas \(2 pelo texto do PDF, 3 pela IA\)\.$/.test(x)) && m.av.some((x) => /figura: p\. 2/.test(x)) && m.reler.some((x) => /Ler as figuras pela IA \(1 página; envia a página inteira\)/.test(x)), JSON.stringify(m));
    const g = await linha(p, "escaneado-grande.pdf");
    ok("IA: PDF escaneado de 35 MB lido INTEIRO, uma página por pedido (16 de 16)", g && g.av.some((x) => /^Lidas todas as 16 páginas \(16 pela IA\)\.$/.test(x)), JSON.stringify(g));
    ok("IA: imagem legível do pptx lida; logotipo repetido não gasta cota", pp && pp.av.some((x) => /^1 imagem lida pela IA/.test(x)) && pp.av.some((x) => /repetida em 3 lugares/.test(x)) && /1 de 1 imagem pela IA/.test(pp.sub), JSON.stringify(pp));
    ok("IA: pedidos de leitura = 1 (foto) + 3 (misto) + 16 (grande) + 1 (pptx)", visoes === 21, String(visoes));
    // ler as figuras da p. 2
    const antes = visoes;
    await p.locator(".vf-item", { hasText: "misto.pdf" }).locator('[data-se="reler"][data-pedido="figuras"]').click();
    await p.waitForTimeout(300); await p.waitForFunction(() => !document.querySelector(".vf-lendo"), null, { timeout: 60000 }); await p.waitForTimeout(300);
    const m2 = await linha(p, "misto.pdf");
    ok("«Ler as figuras»: 1 pedido; o texto do PDF fica e a figura entra à parte; linha marcada", visoes === antes + 1 && m2.av.some((x) => /^Lidas todas as 5 páginas \(2 pelo texto do PDF, 3 pela IA\)\.$/.test(x)) && m2.av.some((x) => /Texto dentro das figuras lido pela IA: p\. 2 \(guardado à parte/.test(x)) && !m2.reler.length && m2.marcado, JSON.stringify(m2));
    // organizar sem IA: origem por página, marcando o que veio da IA
    await p.locator('[data-se="montagem"][data-v="sem-ia"]').click(); await p.waitForTimeout(300);
    await p.locator('[data-se="gerar"]').click(); await p.waitForTimeout(3000);
    const pg = await p.evaluate(() => { const r = window.app.store.get().resumos.filter((x) => x.origem && x.origem.tipo === "organizado").pop(); return r ? { h: r.conteudoHTML, rel: (r.origem.relatorio || {}).linhas || [] } : null; });
    ok("página organizada: «misto.pdf, p. 3 (lida pela IA)», imagem e pptx com origem", pg && /misto\.pdf, p\. 3 \(lida pela IA\)/.test(pg.h) && /misto\.pdf, p\. 1</.test(pg.h) && /misto\.pdf, p\. 2</.test(pg.h) && /misto\.pdf, p\. 2 · figuras \(texto lido pela IA\)/.test(pg.h) && /página 2: texto digital/i.test(pg.h) && /anotacao\.jpg \(texto lido pela IA\)/.test(pg.h) && /aula-imagens\.pptx · slide 2 · imagem \d+ \(texto lido pela IA\)/.test(pg.h), pg && (pg.h.match(/<i>[^<]+<\/i>/g) || []).slice(0, 14).join(" | "));
    ok("relatório da página traz a cobertura de cada arquivo", pg && pg.rel.some((l) => /misto\.pdf: Lidas todas as 5 páginas/.test(l)) && pg.rel.some((l) => /escaneado-grande\.pdf: Lidas todas as 16/.test(l)), pg && pg.rel.slice(-4).join(" ¶ ").slice(0, 300));
  } else {
    ok(`[${suf}] leitura com IA: imagem, misto e pptx`, im && m && pp && m.av.some((x) => /Lidas todas as 5/.test(x)));
    await p.evaluate(() => { const g = [...document.querySelectorAll(".vf-grupo")].find((x) => /Arquivos do computador/.test(x.textContent)); g && g.scrollIntoView({ block: "start" }); }); await p.waitForTimeout(200);
    await limpaToasts(p); await p.screenshot({ path: `${OUT}/leitura-ia-${suf}.png` });
  }
  ok(`[${suf}] sem erros de JavaScript; sem rolagem lateral`, !a.erros.length && !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), a.erros.join(" | "));
  await fechar(a);
}

// ============ 3) COTA no meio: para, diz quais faltaram, e completa depois ============
{
  modo = "cotaDepois"; visoes = 0; okAntesDaCota = 5; atraso = 0;
  const a = await abrir({ comChave: true }); const p = a.p;
  await anexar(p, [fx("escaneado-grande.pdf")]);
  const g = await linha(p, "escaneado-grande.pdf");
  ok("cota: NÃO diz que leu tudo; lista as páginas que faltaram e o motivo", g && g.av.some((x) => /^Lidas 5 de 16 páginas \(5 pela IA\)\.$/.test(x)) && g.av.some((x) => /^NÃO lidas: p\. 6 a 16 \(a cota da IA acabou no meio/.test(x)) && g.reler.some((x) => /Ler as 11 páginas que faltaram/.test(x)) && /5 de 16 páginas/.test(g.sub), JSON.stringify(g));
  await limpaToasts(p);
  await p.evaluate(() => { const g = [...document.querySelectorAll(".vf-grupo")].find((x) => /Arquivos do computador/.test(x.textContent)); g && g.scrollIntoView({ block: "start" }); }); await p.waitForTimeout(200);
  await p.screenshot({ path: `${OUT}/leitura-cota-1366-claro.png` });
  modo = "ok"; const antes = visoes;
  await p.locator('[data-se="reler"][data-pedido="paginas"]').click(); await p.waitForTimeout(300);
  await p.waitForFunction(() => !document.querySelector(".vf-lendo"), null, { timeout: 120000 }); await p.waitForTimeout(300);
  const g2 = await linha(p, "escaneado-grande.pdf");
  ok("«Ler as que faltaram»: lê SÓ as 11 pendentes e completa 16 de 16", visoes - antes === 11 && g2.av.some((x) => /^Lidas todas as 16 páginas \(16 pela IA\)\.$/.test(x)) && !g2.reler.length, `${visoes - antes} pedidos · ${JSON.stringify(g2.av)}`);
  ok("cota: sem erros de JavaScript", !a.erros.length, a.erros.join(" | "));
  await fechar(a);
}

// ============ 4) PARAR no meio ============
{
  modo = "ok"; visoes = 0; atraso = 900;
  const a = await abrir({ comChave: true }); const p = a.p;
  await p.locator('[data-se="arquivos"]').setInputFiles([fx("escaneado-grande.pdf")]);
  await p.waitForFunction(() => /página \d+ \(3 de 16\)/.test((document.querySelector('[data-se="lendo-txt"]') || {}).textContent || ""), null, { timeout: 60000 });
  const prog = await p.evaluate(() => document.querySelector('[data-se="lendo-txt"]').textContent);
  await p.screenshot({ path: `${OUT}/leitura-progresso-1366-claro.png` });
  await p.locator('[data-se="parar-leitura"]').click();
  await p.waitForFunction(() => !document.querySelector(".vf-lendo"), null, { timeout: 60000 }); await p.waitForTimeout(300);
  const g = await linha(p, "escaneado-grande.pdf");
  ok("progresso diz a página; «parar» interrompe e mostra o que faltou", /a IA está lendo a página 3 \(3 de 16\)/.test(prog) && g && g.av.some((x) => /^Lidas \d+ de 16 páginas/.test(x)) && g.av.some((x) => /NÃO lidas: p\. \d+ a 16 \(a leitura foi interrompida\)/.test(x)) && g.reler.length === 1, `${prog} · ${JSON.stringify(g && g.av)}`);
  atraso = 0;
  await fechar(a);
}

// ============ 5) resumo pela IA: o material vai INTEIRO; muitos pedidos pedem confirmação antes ============
{
  modo = "ok"; visoes = 0;
  const a = await abrir({ comChave: true }); const p = a.p;
  await anexar(p, [fx("grande.csv")]);
  await p.locator('[data-se="montagem"][data-v="ia"]').click(); await p.waitForTimeout(300);
  // cancelar na confirmação: nada é gerado e a janela continua aberta
  const antes = await p.evaluate(() => window.app.store.get().resumos.length);
  await p.locator('[data-se="gerar"]').click(); await p.waitForTimeout(1000);
  await p.locator('[data-c="cancel"]').last().click(); await p.waitForTimeout(800);
  ok("cancelar na confirmação: nada é gerado e a janela continua", (await p.evaluate(() => window.app.store.get().resumos.length)) === antes && resumos === 0 && await p.locator('[data-se="gerar"]').isEnabled());
  resumos = 0;
  await p.locator('[data-se="gerar"]').click(); await p.waitForTimeout(1200);
  const aviso = await p.evaluate(() => { const m = [...document.querySelectorAll(".modal-overlay")].pop(); return m ? m.innerText : ""; });
  await p.screenshot({ path: `${OUT}/resumo-confirmar-1366-claro.png` });
  ok("antes de gerar: avisa quantos pedidos, o tempo e a cota", /Resumo do material inteiro: [\d.]+ caracteres, em (\d+) pedidos à IA \(cerca de \d+ min\)/.test(aviso) && /limite por minuto ou do dia/.test(aviso), aviso.slice(0, 300));
  const nPedidos = +((/em (\d+) pedidos/.exec(aviso) || [])[1] || 0);
  await p.locator('[data-c="ok"]', { hasText: "Gerar o resumo completo" }).click();
  await p.waitForFunction(() => !document.querySelector(".is-generating"), null, { timeout: 300000 }); await p.waitForTimeout(2000);
  const rel = await p.evaluate(() => { const x = window.app.store.get().resumos.filter((y) => y.origem && y.origem.tipo === "ia-sintese").pop(); return x ? (x.origem.relatorio || {}).linhas || [] : null; });
  ok("o material inteiro foi resumido: todas as partes, sem amostra", rel && resumos === nPedidos && rel.some((l) => new RegExp(`^Material: [\\d.]+ caracteres, divididos em ${nPedidos} partes, na ordem\\.$`).test(l)) && !rel.some((l) => /só os primeiros|Separados para este resumo|amostra/.test(l)), `${resumos} de ${nPedidos} · ${rel && rel.join(" ¶ ").slice(0, 300)}`);
  await fechar(a);
}
// ============ 6) resumo COM FOCO: todas as fontes vão para a IA; o foco só orienta ============
{
  modo = "ok"; visoes = 0; resumos = 0; corpos = [];
  const a = await abrir({ comChave: true }); const p = a.p;
  await anexar(p, [fx("texto.txt"), fx("aula-prescricao.pptx")]);
  await p.locator('[data-se="montagem"][data-v="ia"]').click(); await p.waitForTimeout(300);
  await p.locator('[data-se="foco"]').fill("decadência"); await p.waitForTimeout(200);
  const desc = await p.locator("#est-foco-d").textContent();
  await p.locator('[data-se="gerar"]').click();
  await p.waitForFunction(() => !document.querySelector(".is-generating"), null, { timeout: 120000 }); await p.waitForTimeout(1500);
  const enviado = corpos.join("\n");
  ok("com foco: o texto que NÃO fala do foco também vai para a IA", /interrupção da prescrição \(art\. 202, CC\)/.test(enviado) && /Prescrição e decadência/.test(enviado), `${corpos.length} pedido(s)`);
  ok("com foco: a IA recebe o foco como ênfase, com ordem de resumir tudo", /FOCO PEDIDO PELO ALUNO: «decadência»/.test(enviado) && /sem omitir assuntos/.test(enviado) && !/Resuma SÓ o que o conteúdo diz/.test(enviado));
  const rel = await p.evaluate(() => { const x = window.app.store.get().resumos.filter((y) => y.origem && y.origem.tipo === "ia-sintese").pop(); return x ? (x.origem.relatorio || {}).linhas || [] : []; });
  ok("com foco: o relatório diz que o material entrou inteiro e aponta a fonte sem o assunto", rel.some((l) => /^Foco «decadência»: orientou a ênfase do resumo; o material marcado entrou inteiro/.test(l)) && rel.some((l) => /Sem nada sobre o foco, mas resumidas mesmo assim: texto\.txt/.test(l)), rel.slice(0, 3).join(" ¶ "));
  ok("com foco: a dica do campo diz que o resumo cobre tudo", /cobre sempre tudo o que você marcou/.test(desc || ""), desc);
  ok("com foco: sem erros de JavaScript", !a.erros.length, a.erros.join(" | "));
  await fechar(a);
}
console.log(`\n${res.filter((l) => l.startsWith("OK")).length} OK, ${res.filter((l) => l.startsWith("FALHA")).length} FALHA`);
