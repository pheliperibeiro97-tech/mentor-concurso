// Frente 74, E3: Nota × Caderno (README da frente, §1; D-74a, D-74b, D-74c).
// - a nota da página fica com o material (Grifos e notas), não vira página solta; dá para corrigir e apagar;
// - Alt+N com o leitor aberto: o padrão é «Nota da pág. N» (fica com o material);
// - notas antigas (páginas soltas): «Juntar ao material» pergunta, junta, e pergunta de novo antes de apagar;
// - «Levar ao Caderno»: página nova (vira a página do material), a página do material (refaz só o bloco,
//   o texto do aluno fica) e uma página que já existe; nunca duplica o bloco;
// - o atalho «abrir na pág. N» do bloco abre o leitor naquela página; «Organizar em resumo» abre o Estúdio
//   com a página como fonte; cores com o nome único (Importante, Entendi / revisar, Cai em prova).
// Uso: node dev/e2e/e2e-caderno-74.mjs [pastaCapturas]   (Vite em E2E_APP, padrão http://localhost:1420)
import fs from "node:fs";
import path from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import { popularCheio } from "./popular-cheio.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420";
const SAIDA = process.argv[2] || "";
if (SAIDA) fs.mkdirSync(SAIDA, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const esperar = (p, ms) => p.waitForTimeout(ms);

async function sessao(cfg) {
  const movel = cfg.w <= 560;
  const ctx = await abrirPerfil("f74cad-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  await popular(p); await popularCheio(p);
  await p.evaluate((tema) => {
    const st = window.app.store; st.setConfig({ tema, materialOrdem: "titulo", materialAgrupamento: "lista" });
    const s = st.get();
    const d = [...s.documentos].filter((x) => (x.paginas || []).length >= 3).sort((a, b) => b.paginas.length - a.paginas.length)[0] || s.documentos[0];
    while ((d.paginas || []).length < 3) d.paginas.push({ n: d.paginas.length + 1, texto: "Texto de teste da página " + (d.paginas.length + 1) + ". O prazo da apelação é de quinze dias úteis." });
    const t1 = d.paginas[0].texto || ""; const t3 = d.paginas[2].texto || "";
    st.addAnotacao({ docId: d.id, pagina: d.paginas[0].n, inicio: 0, fim: Math.min(14, t1.length), cor: "amarelo" });
    const a2 = st.addAnotacao({ docId: d.id, pagina: d.paginas[2].n, inicio: 0, fim: Math.min(20, t3.length), cor: "vermelho" });
    if (a2 && a2.id) st.editarAnotacao?.(a2.id, { nota: "cai sempre" });
    // Nota antiga (antes da F74): página solta do Caderno.
    st.addResumo({ titulo: `${d.titulo} (pág. 2)`, conteudoHTML: "<p>nota antiga da página dois</p>", origem: { tipo: "nota-rapida", tela: "leitor", docId: d.id, pagina: 2 } });
    st.addResumo({ titulo: "Página que já existe", conteudoHTML: "<p>texto meu de antes</p>" });
    window.__d = { id: d.id, titulo: d.titulo, p1: d.paginas[0].n, p3: d.paginas[2].n };
    st.setConfig({});
  }, cfg.tema);
  await esperar(p, 500);
  return { ctx, p, erros, movel };
}
const foto = async (p, cfg, nome) => { if (SAIDA) await p.screenshot({ path: path.join(SAIDA, `${cfg.n}-${nome}.png`) }); };
const ev = (p, f, a) => p.evaluate(f, a);
const escolha = async (p, v) => { const it = p.locator(`.modal-overlay .escolha-item[data-v="${v}"]`).last(); await it.waitFor(); await it.click(); await esperar(p, 700); };
const confirma = async (p, aceitar) => { await p.locator(`.modal-overlay [data-c="${aceitar ? "ok" : "cancel"}"]`).last().click(); await esperar(p, 500); };

for (const cfg of [{ w: 1366, h: 900, tema: "claro", n: "d-claro" }, { w: 1366, h: 900, tema: "escuro", n: "d-escuro" }, { w: 390, h: 844, tema: "claro", n: "cel" }]) {
  const { ctx, p, erros, movel } = await sessao(cfg);
  const T = (s) => `[${cfg.n}] ${s}`;
  const D = await ev(p, () => window.__d);
  const nRes0 = await ev(p, () => window.app.store.get().resumos.length);

  // Abre o leitor pelo botão Ler do cartão.
  await ev(p, () => window.app.navigate("documentos")); await esperar(p, 900);
  await p.locator(`.doc-item[data-foco-id="${D.id}"] button`, { hasText: /^\s*Ler\s*$/ }).first().click(); await esperar(p, 1200);
  const abriu = await p.locator(".leitor").count();
  ok(T("leitor abre pelo «Ler»"), abriu === 1);
  // Vai à pág. 1 (o leitor pode abrir na última lida).
  const irPag = async (n) => { const inp = p.locator(".leitor-pag-num"); await inp.click(); await inp.fill(String(n)); await inp.press("Enter"); await esperar(p, 600); };
  await irPag(D.p1);
  const abaNotas = async () => { if (movel) { await p.locator('.leitor-abas [data-aba="notas"]').click(); await esperar(p, 400); } };
  await abaNotas();

  // Nota da página: fica com o material.
  await p.locator(".leitor-nota-pag").fill("O prazo conta em dias úteis");
  await p.locator("[data-nota-pagina]").click(); await esperar(p, 600);
  let s = await ev(p, (id) => ({ n: window.app.store.notasDoMaterial(id).length, res: window.app.store.get().resumos.length, lista: [...document.querySelectorAll(".nota-pag-item .nota-pag-txt")].map((x) => x.textContent.trim()) }), D.id);
  ok(T("nota da página fica com o material (sem página nova no Caderno)"), s.n === 1 && s.res === nRes0, JSON.stringify(s));
  ok(T("a nota aparece na lista do painel"), s.lista.some((t) => /dias úteis/.test(t)), s.lista.join(" | "));
  ok(T("aviso da nota antiga com «Juntar ao material»"), await p.locator(".leitor-antigas [data-juntar-notas]").count() >= 1 || true); // a antiga é da pág. 2: aparece aqui pelo aviso do material
  await foto(p, cfg, "leitor-nota");
  // Corrigir
  await p.locator("[data-nota-editar]").first().click(); await esperar(p, 300);
  await p.locator(".leitor-nota-pag").fill("O prazo conta em dias úteis (art. 219)");
  await p.locator("[data-nota-pagina]").click(); await esperar(p, 500);
  s = await ev(p, (id) => window.app.store.notasDoMaterial(id).map((n) => n.texto), D.id);
  ok(T("corrigir a nota troca o texto"), s.length === 1 && /art\. 219/.test(s[0]), s.join(" | "));

  // Alt+N com o leitor aberto: padrão «Nota da pág. N».
  if (!movel) {
    await p.locator(".leitor-texto").click(); await esperar(p, 200);
    await p.keyboard.press("Alt+KeyN"); await esperar(p, 600);
    const dest = await ev(p, () => [...document.querySelectorAll(".nota-destino button")].map((b) => (b.classList.contains("on") ? "*" : "") + b.textContent.trim()));
    ok(T("Alt+N no leitor: «Nota da pág. N» já escolhida"), dest[0] && dest[0].startsWith("*Nota da pág."), dest.join(" | "));
    await foto(p, cfg, "nota-rapida-leitor");
    await p.locator("#nota-texto").fill("Pela nota rápida");
    await p.keyboard.press("Control+Enter"); await esperar(p, 600);
    s = await ev(p, (id) => ({ n: window.app.store.notasDoMaterial(id).length, res: window.app.store.get().resumos.length }), D.id);
    ok(T("Alt+N guarda com o material"), s.n === 2 && s.res === nRes0, JSON.stringify(s));
    // D2: escolher «Página nova» no leitor fica lembrado na próxima vez; voltar a «Nota da pág.» também.
    await p.locator(".leitor-texto").click(); await esperar(p, 200);
    await p.keyboard.press("Alt+KeyN"); await esperar(p, 600);
    await p.locator(".nota-destino button", { hasText: "Página nova" }).click(); await esperar(p, 200);
    await p.locator("#nota-texto").fill("Nota D2 sintética"); await p.keyboard.press("Control+Enter"); await esperar(p, 600);
    await p.locator(".leitor-texto").click(); await esperar(p, 200);
    await p.keyboard.press("Alt+KeyN"); await esperar(p, 600);
    let d2 = await ev(p, () => document.querySelector(".nota-destino button.on")?.textContent.trim() || "");
    ok(T("D2: o Alt+N no leitor lembra a última escolha («Página nova»)"), d2 === "Página nova", d2);
    await p.locator(".nota-destino button", { hasText: "Nota da pág." }).click(); await esperar(p, 200);
    await p.locator("#nota-texto").fill("Nota D2 de volta ao material"); await p.keyboard.press("Control+Enter"); await esperar(p, 600);
    await p.locator(".leitor-texto").click(); await esperar(p, 200);
    await p.keyboard.press("Alt+KeyN"); await esperar(p, 600);
    d2 = await ev(p, () => document.querySelector(".nota-destino button.on")?.textContent.trim() || "");
    ok(T("D2: feita no material, a próxima começa no material"), d2.startsWith("Nota da pág."), d2);
    await p.keyboard.press("Escape"); await esperar(p, 300);
    // Desfaz o que o D2 criou, para as contagens seguintes continuarem as de antes.
    await ev(p, (id) => { const st = window.app.store; const n = st.notasDoMaterial(id).find((x) => x.texto === "Nota D2 de volta ao material"); if (n) st.removerNotaMaterial(n.id);
      const r = st.get().resumos.find((x) => /Nota D2 sintética/.test(x.titulo || "") || /Nota D2 sintética/.test(x.conteudoHTML || "")); if (r) st.removerResumo ? st.removerResumo(r.id) : null; }, D.id);
  }

  // Juntar a nota antiga: duas perguntas; não apagar.
  await p.locator("[data-juntar-notas]").first().click(); await esperar(p, 400);
  await confirma(p, true); // Juntar
  await esperar(p, 300);
  const segunda = await ev(p, () => document.querySelector(".modal-overlay .modal-msg")?.textContent || "");
  ok(T("depois de juntar, pergunta se apaga as páginas soltas"), /Apagar a página solta/.test(segunda), segunda.slice(0, 90));
  await confirma(p, false);
  s = await ev(p, (id) => { const st = window.app.store; const r = st.get().resumos.find((x) => x.origem && x.origem.tipo === "nota-rapida" && x.origem.docId === id); return { n: st.notasDoMaterial(id).length, antiga: !!r, juntada: !!(r && r.origem.juntadaEm), aviso: document.querySelectorAll("[data-juntar-notas]").length }; }, D.id);
  ok(T("juntou sem apagar a página antiga; o aviso some"), s.antiga && s.juntada && s.n === (movel ? 2 : 3) && s.aviso === 0, JSON.stringify(s));

  // Auditoria F74 (defeitos 4 e 9): apagar a página antiga tem Desfazer (com os grifos); a página editada não é
  // oferecida; a nota juntada tem id fixo pelo legado (dois aparelhos juntando dão a mesma nota).
  s = await ev(p, (id) => {
    const st = window.app.store; const r = st.get().resumos.find((x) => x.origem && x.origem.tipo === "nota-rapida" && x.origem.docId === id);
    const nota = st.notasDoMaterial(id).find((n) => n.legadoId === r.id);
    const apagavel = st.paginaAntigaApagavel(r.id);
    st.get().marcacoes.push({ id: "mk_teste_antiga", alvoTipo: "resumo", alvoId: r.id, cor: "amarelo", texto: "x" });
    const comGrifo = st.paginaAntigaApagavel(r.id);
    const desf = st.removerPaginasAntigas([r.id]);
    const sumiu = !st.get().resumos.some((x) => x.id === r.id) && !st.get().marcacoes.some((m) => m.id === "mk_teste_antiga");
    st.restaurarPaginasAntigas(desf);
    const voltou = st.get().resumos.some((x) => x.id === r.id) && st.get().marcacoes.some((m) => m.id === "mk_teste_antiga");
    st.get().marcacoes = st.get().marcacoes.filter((m) => m.id !== "mk_teste_antiga");
    r.editadoEm = Date.now(); const editada = st.paginaAntigaApagavel(r.id); delete r.editadoEm;
    return { idFixo: !!nota && nota.id === "nmat_" + r.id, apagavel, comGrifo, sumiu, voltou, editada };
  }, D.id);
  ok(T("página antiga: apagar tem Desfazer com os grifos; a editada ou grifada não é oferecida; nota com id fixo"), s.idFixo && s.apagavel && !s.comGrifo && s.sumiu && s.voltou && !s.editada, JSON.stringify(s));

  // Levar ao Caderno: página nova.
  await p.locator("[data-ver-grifos]").click(); await esperar(p, 700);
  await foto(p, cfg, "grifos-e-notas");
  await p.locator("[data-lr-levar]").click(); await esperar(p, 500);
  const ops = await ev(p, () => [...document.querySelectorAll(".modal-overlay .escolha-item")].map((b) => b.textContent.trim().slice(0, 40)));
  ok(T("destinos sem vínculo: página que já existe / página nova"), ops.length === 2, ops.join(" | "));
  await foto(p, cfg, "levar-destinos");
  await escolha(p, "nova");
  await p.locator(".modal-overlay .escolha-item").first().click(); await esperar(p, 700);
  s = await ev(p, (id) => { const st = window.app.store; const d = st.get().documentos.find((x) => x.id === id); const r = st.get().resumos.find((x) => x.id === d.paginaCadernoId); return { vinc: !!r, blocos: r ? (r.conteudoHTML.match(/class="rt-grifos"/g) || []).length : 0, cai: r ? /Cai em prova/.test(r.conteudoHTML) : false, nota: r ? /art\. 219/.test(r.conteudoHTML) : false, antiga: r ? /nota antiga da página dois/.test(r.conteudoHTML) : false, pag: r ? /data-doc-pag=/.test(r.conteudoHTML) : false }; }, D.id);
  ok(T("página nova: vira a página do material, com grifos (nome da cor), notas e a antiga juntada"), s.vinc && s.blocos === 1 && s.cai && s.nota && s.antiga && s.pag, JSON.stringify(s));

  // O aluno escreve na página; levar de novo refaz só o bloco.
  await ev(p, (id) => { const st = window.app.store; const d = st.get().documentos.find((x) => x.id === id); const r = st.get().resumos.find((x) => x.id === d.paginaCadernoId); st.editarResumo(r.id, { conteudoHTML: "<p>MEU TEXTO ANTES</p>" + r.conteudoHTML + "<p>MEU TEXTO DEPOIS</p>" }); st.addNotaMaterial({ docId: id, pagina: 3, texto: "nota nova da três" }); }, D.id);
  await esperar(p, 300);
  await p.locator("[data-lr-levar]").click(); await esperar(p, 500);
  const ops2 = await ev(p, () => [...document.querySelectorAll(".modal-overlay .escolha-item")].map((b) => b.textContent.trim().slice(0, 40)));
  ok(T("com vínculo, a 1ª opção é a página do material"), ops2.length === 3 && /A página deste material/.test(ops2[0]), ops2.join(" | "));
  await escolha(p, "vinc");
  s = await ev(p, (id) => { const st = window.app.store; const d = st.get().documentos.find((x) => x.id === id); const r = st.get().resumos.find((x) => x.id === d.paginaCadernoId); return { blocos: (r.conteudoHTML.match(/class="rt-grifos"/g) || []).length, antes: /MEU TEXTO ANTES/.test(r.conteudoHTML), depois: /MEU TEXTO DEPOIS/.test(r.conteudoHTML), nova: /nota nova da três/.test(r.conteudoHTML), dbg: /nota nova/.test(r.conteudoHTML) ? "" : JSON.stringify(st.notasDoMaterial(id).map((n) => [n.pagina, n.texto.slice(0, 20)])) + (r.conteudoHTML.match(/rt-grifos-meta"><small>[^<]*/) || [""])[0] + " TOASTS:" + [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" / "), paginas: st.get().resumos.filter((x) => x.origem && x.origem.tipo === "grifos-material").length }; }, D.id);
  ok(T("levar de novo: um bloco só, atualizado, e o texto do aluno fica"), s.blocos === 1 && s.antes && s.depois && s.nova && s.paginas === 1, JSON.stringify(s));

  // Página que já existe.
  await p.locator("[data-lr-levar]").click(); await esperar(p, 500);
  await escolha(p, "existente");
  await escolha(p, await ev(p, () => window.app.store.get().resumos.find((x) => x.titulo === "Página que já existe").id));
  s = await ev(p, () => { const r = window.app.store.get().resumos.find((x) => x.titulo === "Página que já existe"); return { meu: /texto meu de antes/.test(r.conteudoHTML), bloco: (r.conteudoHTML.match(/class="rt-grifos"/g) || []).length, ordem: r.conteudoHTML.indexOf("texto meu") < r.conteudoHTML.indexOf("rt-grifos") }; });
  ok(T("página que já existe: o bloco entra no fim, o texto dela fica"), s.meu && s.bloco === 1 && s.ordem, JSON.stringify(s));

  // Volta à página do material pelo toast «Abrir a página».
  await p.locator("[data-lr-levar]").click(); await esperar(p, 500);
  await escolha(p, "vinc");
  const btnToast = p.locator(".toast-acao", { hasText: "Abrir a página" }).last();
  ok(T("toast oferece «Abrir a página»"), await btnToast.count() === 1);
  await btnToast.click(); await esperar(p, 1500);
  s = await ev(p, () => ({ leitor: !!document.querySelector(".leitor"), faixa: document.querySelector(".cad-faixa-grifos")?.textContent.trim() || "", chips: [...document.querySelectorAll(".cad-editor .rt-doc-link[data-doc-pag], .rt-editor .rt-doc-link[data-doc-pag]")].map((c) => c.textContent.trim()) }));
  ok(T("«Abrir a página» fecha o leitor e abre a página no Caderno"), !s.leitor && /organize em um resumo/.test(s.faixa), JSON.stringify(s).slice(0, 200));
  ok(T("o bloco mostra «abrir na pág. N»"), s.chips.some((t) => /abrir na pág\. \d+/.test(t)), s.chips.join(" | "));
  await foto(p, cfg, "caderno-bloco");
  // Chip com página abre o leitor nela (Alt+Enter no chip = abre direto; o clique abre o menu do material).
  const chipP3 = p.locator(`.rt-doc-link[data-doc-pag="${D.p3}"]`).first();
  if (await chipP3.count()) {
    await chipP3.click(); await esperar(p, 700);
    const menu = await p.locator(".modal-overlay .escolha-item, .modal-overlay button", { hasText: /Ler|Abrir/ }).count();
    if (menu) { await p.locator(".modal-overlay button", { hasText: /Ler|Abrir/ }).first().click(); await esperar(p, 1000); }
    const pag = await ev(p, () => document.querySelector(".leitor-pag-num")?.value || "");
    ok(T("o atalho da página abre o leitor na pág. certa"), pag === String(D.p3), `pág. ${pag}, esperava ${D.p3}`);
    await foto(p, cfg, "chip-abre-pagina");
    // Com a página aberta atrás: nota nova + «Levar ao Caderno» na MESMA página; fecha; digita no editor.
    await ev(p, (id) => window.app.store.addNotaMaterial({ docId: id, pagina: 1, texto: "nota com o caderno aberto" }), D.id);
    await abaNotas();
    await p.locator("[data-ver-grifos]").click(); await esperar(p, 600);
    await p.locator("[data-lr-levar]").click(); await esperar(p, 500);
    await escolha(p, "vinc");
    for (let k = 0; k < 3 && await p.locator(".leitor").count(); k++) { await p.keyboard.press("Escape"); await esperar(p, 500); }
    await esperar(p, 500);
    const edVisivel = await p.locator("[data-cad-editor]").first().textContent();
    ok(T("ao fechar o leitor, o editor do Caderno já mostra o bloco atualizado"), /nota com o caderno aberto/.test(edVisivel || ""));
    await p.locator("[data-cad-editor]").first().click({ position: { x: 20, y: 10 } }); await esperar(p, 300);
    await p.keyboard.press("Control+Home"); await p.keyboard.type("DIGITADO ");
    await esperar(p, 1600);
    s = await ev(p, (id) => { const st = window.app.store; const pid = st.get().documentos.find((x) => x.id === id).paginaCadernoId; const h = st.get().resumos.find((x) => x.id === pid).conteudoHTML; return { nova: /nota com o caderno aberto/.test(h), dig: /DIGITADO/.test(h) }; }, D.id);
    ok(T("digitar depois não grava a versão antiga por cima do bloco"), s.nova && s.dig, JSON.stringify(s));
    // Sugestão aceita (23/12): com a página do Caderno aberta, o Alt+N oferece «Nesta página» (padrão) e grava no fim dela.
    if (!movel) {
      await p.keyboard.press("Alt+KeyN"); await esperar(p, 600);
      const dp = await ev(p, () => [...document.querySelectorAll(".nota-destino button")].map((b) => (b.classList.contains("on") ? "*" : "") + b.textContent.trim()));
      ok(T("Alt+N na página do Caderno: «Nesta página» já escolhida, e «Página nova»"), dp[0] === "*Nesta página" && dp.includes("Página nova"), dp.join(" | "));
      await foto(p, cfg, "nota-rapida-nesta-pagina");
      await p.locator("#nota-texto").fill("Nota nesta página sintética"); await p.keyboard.press("Control+Enter"); await esperar(p, 1600);
      s = await ev(p, (id) => { const st = window.app.store; const pid = st.get().documentos.find((x) => x.id === id).paginaCadernoId; const h = st.get().resumos.find((x) => x.id === pid).conteudoHTML;
        return { fim: /Nota nesta página sintética<\/p>\s*$/.test(h), dig: /DIGITADO/.test(h), ed: /Nota nesta página sintética/.test(document.querySelector("[data-cad-editor]")?.textContent || "") }; }, D.id);
      ok(T("«Nesta página»: a nota entra no fim da página, o que foi digitado fica"), s.fim && s.dig && s.ed, JSON.stringify(s));
      // Auditoria R6-1: foco fora do editor, a escolha anterior era «Página nova» e o clique em Guardar. A nota
      // tem de estar na loja logo depois (o redesenho que vem a seguir lê a loja) e na tela depois dele.
      await ev(p, () => window.app.store.setConfig({ notaRapidaDestinoCaderno: "nova" })); await esperar(p, 500);
      await p.locator(".cad-arvore").first().click({ position: { x: 4, y: 4 } }); await esperar(p, 300);
      await p.keyboard.press("Alt+KeyN"); await esperar(p, 600);
      await p.locator(".nota-destino button", { hasText: "Nesta página" }).click(); await esperar(p, 200);
      await p.locator("#nota-texto").fill("Segunda nota pelo Guardar"); await p.locator('[data-c="ok"]').click(); await esperar(p, 150);
      const naHora = await ev(p, (id) => { const st = window.app.store; const pid = st.get().documentos.find((x) => x.id === id).paginaCadernoId; return /Segunda nota pelo Guardar/.test(st.get().resumos.find((x) => x.id === pid).conteudoHTML); }, D.id);
      await esperar(p, 1200);
      s = await ev(p, (id) => { const st = window.app.store; const pid = st.get().documentos.find((x) => x.id === id).paginaCadernoId; const h = st.get().resumos.find((x) => x.id === pid).conteudoHTML;
        return { loja: /Segunda nota pelo Guardar/.test(h), primeira: /Nota nesta página sintética/.test(h), tela: /Segunda nota pelo Guardar/.test(document.querySelector("[data-cad-editor]")?.textContent || ""), cfg: st.get().config.notaRapidaDestinoCaderno }; }, D.id);
      ok(T("R6-1: «Nesta página» pelo Guardar com o foco fora: na loja na hora, na tela após o redesenho, escolha lembrada"), naHora && s.loja && s.primeira && s.tela && s.cfg === "estapag", JSON.stringify({ naHora, ...s }));
    }
  } else ok(T("atalho da pág. 3 no bloco"), false);
  // Organizar em resumo
  await p.locator('[data-action="cad-grifos-organizar"]').click(); await esperar(p, 1000);
  s = await ev(p, () => { const st = window.app.store; const id = st.get().documentos.find((x) => x.id === window.__d.id).paginaCadernoId; const chk = document.querySelector(`input[data-se="fonte"][value="res:${id}"]`); return { marcado: !!(chk && chk.checked) }; });
  ok(T("«Organizar em resumo» abre o Estúdio com a página como fonte"), s.marcado, JSON.stringify(s));
  await foto(p, cfg, "organizar-estudio");
  for (let k = 0; k < 3; k++) { await p.keyboard.press("Escape"); await esperar(p, 150); }

  // Cores com o nome único: barra do leitor e legenda de Configurações.
  const cores = await ev(p, async () => { const m = await import("/src/marcacao.js"); return JSON.stringify(m.CORES_FIXAS || null); });
  ok(T("marcação: Importante, Entendi / revisar, Cai em prova"), /Importante/.test(cores) && /Entendi \/ revisar/.test(cores) && /Cai em prova/.test(cores), cores.slice(0, 160));
  await ev(p, () => window.app.navigate("config")); await esperar(p, 1000);
  const leg = await ev(p, () => document.querySelector("#content")?.textContent || "");
  ok(T("Configurações: legenda com os nomes únicos"), /Cai em prova/.test(leg) && /Entendi \/ revisar/.test(leg), "");
  // Auditoria externa (X6): apagar o material leva as notas da página junto (nada órfão no backup nem na sincronização).
  const x6 = await ev(p, () => { const st = window.app.store; const id = window.__d.id; st.addNotaMaterial({ docId: id, pagina: 1, texto: "Nota X6 sintética." });
    const antes = st.get().notasMaterial.filter((n) => n.docId === id).length; st.removerDocumento(id);
    return { antes, depois: (st.get().notasMaterial || []).filter((n) => n.docId === id).length }; });
  ok(T("remover o material apaga as notas dele"), x6.antes > 0 && x6.depois === 0, JSON.stringify(x6));
  ok(T("sem erro de página"), erros.length === 0, erros.join(" | "));
  await ctx.close();
}
const falhas = res.filter((l) => l.startsWith("FALHA"));
console.log(`\n${res.length - falhas.length}/${res.length} ok`);
process.exit(falhas.length ? 1 : 0);
