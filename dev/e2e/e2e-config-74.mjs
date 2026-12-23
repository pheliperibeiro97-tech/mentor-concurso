// Frente 74, E7: Configurações (README da frente, §8; D-74o, D-74p, D-74q, D-74r).
// Percorre CADA controle das abas (Estudo · IA · Aparência · Dados · Sobre), muda com clique real, confere que
// grava a MESMA chave de `config` de antes (e só ela), recarrega a página e confere que ficou.
//
// Controle → chave gravada (igual antes e depois da E7):
//   Estudo     Data da prova (campo) → dataProva · «Ainda sem data» → dataProva (limpa) · Metas h/min → metaDiariaMin+dispDiariaMin,
//              metaSemanalMin, metaMensalMin · «Sem meta» → as três metas (zera) · Reta final → retaDias · Dias de estudo → diasFolga ·
//              Ordem do estudo → baseEstudo · Revisão de tópicos → revisaoTopicoAuto · Semáforo → perfRuim+perfBom · Alarme → somAlarme
//   IA         Provedor → iaProvider · Salvar IA → iaProvider, iaKey, iaKeyReserva, iaKeyTerceira, *Nota, iaModelo · Tipo da chave → iaPlano
//              (+ transcricaoAceiteEm, transcricaoChavePagaEm) · remover chave → iaKey · Mentor sozinho → mentorAutoSemanal ·
//              Explicar erro → comentarioAutoErro · IA mais forte → iaRoteador
//   Aparência  Tema → tema · Paleta → paletaCores · Cores dos grifos → paletaMarcacao · Botões da barra → botoesOcultos, ordemNav ·
//              Atalhos → atalhos · Lembretes → notificacoes (ativar, diario, horario; as demais só no app desktop)
//   Dados      Dados do concurso → abre a janela da F73 (concurso/perfil) · Regra de aprovação → concurso.regra · Descartar PDF →
//              descartarPdfAposImport · Sincronização: só inspecionada (nunca conecta)
//   Sobre      Guia, sugestão, diagnóstico, versão (sem chave)
// Uso: E2E_APP=http://localhost:1422 node dev/e2e/e2e-config-74.mjs [pastaCapturas] [claro|escuro|cel]
import fs from "node:fs";
import path from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import { popularCheio } from "./popular-cheio.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420";
const SAIDA = process.argv[2] || "";
const SO = process.argv[3] || "";
if (SAIDA) fs.mkdirSync(SAIDA, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const esperar = (p, ms) => p.waitForTimeout(ms);
const CFGS = [{ w: 1366, h: 900, tema: "claro", n: "d-claro" }, { w: 1366, h: 900, tema: "escuro", n: "d-escuro" }, { w: 390, h: 844, tema: "claro", n: "cel" }].filter((c) => !SO || c.n.includes(SO));

for (const cfg of CFGS) {
  const movel = cfg.w <= 560;
  const T = (s) => `[${cfg.n}] ${s}`;
  const ctx = await abrirPerfil("f74cfg-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
  const rede = [];
  await ctx.route("**/*", (r) => { const u = r.request().url(); if (/pages\.dev|cofre/i.test(u)) rede.push(u); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  await popular(p); await popularCheio(p);
  await p.evaluate((tema) => {
    const st = window.app.store; const s = st.get();
    // Nunca sincronização: nada de syncNuvem/sync no estado.
    delete s.config.syncNuvem; delete s.config.sync;
    st.setConfig({ tema, iaProvider: "gemini", iaKey: "chave-ficticia-principal-0000000000000000000000000", iaKeyReserva: "chave-ficticia-reserva-11111111111111111111111111", iaModelo: "", metaDiariaMin: 120, metaSemanalMin: 600, metaMensalMin: 0, dataProva: "2027-06-01" });
  }, cfg.tema);
  await esperar(p, 800);
  // Lê também as chaves por-concurso (acessores não enumeráveis: dataProva, metas, retaDias…).
  const snap = () => p.evaluate(() => { const c = window.app.store.get().config; const o = JSON.parse(JSON.stringify(Object.fromEntries(Object.getOwnPropertyNames(c).map((k) => [k, c[k]]))));
    // «ultimoDiario» é gravado pelo próprio app ao abrir, se o horário do aviso já passou: depende da hora do relógio, não do ajuste.
    if (o.notificacoes) delete o.notificacoes.ultimoDiario; return o; });
  const aba = async (a) => { await p.evaluate((x) => window.app.navigate("config", { aba: x }), a); await esperar(p, 700); };
  const foto = async (nome) => { if (!SAIDA) return; await p.screenshot({ path: path.join(SAIDA, `${cfg.n}-${nome}.png`) }); };

  // Muda com `fn` (cliques reais), confere o conjunto EXATO de chaves alteradas, recarrega e confere que ficou.
  async function mudar(nome, abaId, fn, esperadas, { recarregar = true } = {}) {
    await aba(abaId);
    const a = await snap();
    await fn();
    await esperar(p, 1000);
    const b = await snap();
    const ch = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).sort();
    ok(T(`${nome}: grava ${esperadas.length ? esperadas.join(" + ") : "nada"}`), JSON.stringify(ch) === JSON.stringify([...esperadas].sort()), ch.join(","));
    if (!esperadas.length || !recarregar) return;
    await esperar(p, 1200); await p.reload(); await esperar(p, 2500);
    const c = await snap();
    ok(T(`${nome}: continua depois de recarregar`), esperadas.every((k) => JSON.stringify(c[k]) === JSON.stringify(b[k])), esperadas.filter((k) => JSON.stringify(c[k]) !== JSON.stringify(b[k])).join(","));
  }
  const escolha = async (v) => { const it = p.locator(`.modal-overlay .escolha-item[data-v="${v}"]`).last(); await it.waitFor(); await it.click(); await esperar(p, 600); };
  const confirma = async (sim) => { await p.locator(`.modal-overlay [data-c="${sim ? "ok" : "cancel"}"]`).last().click(); await esperar(p, 400); };

  // ---------------------------------------------------------------- estrutura (abas, sem controle nativo, sem aspas angulares)
  await aba("estudo");
  const abas = await p.evaluate(() => [...document.querySelectorAll("[data-aba-btn]")].map((b) => b.textContent.trim()));
  ok(T("abas: Estudo · IA · Aparência · Dados · Sobre"), abas.join("|") === "Estudo|IA|Aparência|Dados|Sobre", abas.join("|"));
  const guia = await p.evaluate(() => { const b = document.querySelector('.page-head [data-action="abrir-guia"]'); const g = document.querySelector(".guia-card"); return { cab: !!b, forte: b ? /btn-primary/.test(b.className) : null, antigo: !!g }; });
  ok(T("«Guia» discreto no cabeçalho (sem botão verde gigante)"), guia.cab && guia.forte === false && !guia.antigo, JSON.stringify(guia));
  for (const a of ["estudo", "ia", "aparencia", "conta", "sobre"]) {
    await aba(a);
    const e = await p.evaluate((x) => {
      const raiz = document.querySelector(`.cfg-aba[data-aba="${x}"]`); const vis = (el) => el.getClientRects().length > 0;
      const txt = raiz.innerText + " " + [...raiz.querySelectorAll("[data-tip]")].map((n) => n.getAttribute("data-tip")).join(" ");
      return {
        selects: raiz.querySelectorAll("select").length,
        nativos: raiz.querySelectorAll('input[type="time"], input[type="date"], input[type="radio"]').length,
        angulares: /[«»]/.test(txt), travessao: /[—–]/.test(txt),
        fortes: [...raiz.querySelectorAll(".btn-primary")].filter(vis).length,
        titulosRepetidos: !!raiz.querySelector(".cfg-grupo-titulo"),
        font: [...raiz.querySelectorAll("*")].some((n) => /system-ui|Segoe UI|Arial|Helvetica/i.test(getComputedStyle(n).fontFamily) && !/Inter|Geist|Manrope|var/i.test(getComputedStyle(n).fontFamily) && n.textContent.trim() && n.children.length === 0 && false),
      };
    }, a);
    ok(T(`${a}: sem select nem data/hora nativos`), e.selects === 0 && e.nativos === 0, JSON.stringify(e));
    ok(T(`${a}: sem «» nem travessão nos textos e no «i»`), !e.angulares && !e.travessao);
    ok(T(`${a}: no máximo um verde forte`), e.fortes <= 1, String(e.fortes));
    ok(T(`${a}: sem título repetido dentro da aba`), !e.titulosRepetidos);
    await foto(a);
  }
  if (movel) {
    const r = await p.evaluate(() => [...document.querySelectorAll(".mbb-lbl")].map((x) => x.textContent.trim()));
    ok(T("D-74r: barra de baixo diz Planejamento e Acompanhamento"), r.includes("Planejamento") && r.includes("Acompanhamento") && !r.includes("Plano") && !r.includes("Progresso"), r.join("|"));
    const corta = await p.evaluate(() => [...document.querySelectorAll(".mbb-item")].some((i) => i.scrollWidth > i.clientWidth + 1));
    ok(T("D-74r: os rótulos cabem na barra de baixo"), !corta);
  }

  // ---------------------------------------------------------------- ESTUDO
  // Decisão de 23/12/2026: a data da prova mora na janela «Dados do concurso»; a linha da aba Estudo abre a janela.
  await mudar("Data da prova (pela janela Dados do concurso)", "estudo", async () => {
    await p.locator("#cfg-prova").click(); await esperar(p, 600);
    await p.locator("#cd-prova").click(); await p.locator(".dp-dia:not([disabled])").nth(12).click(); await esperar(p, 300);
    await p.locator('.mm-corpo [data-action="cd-salvar"]').click();
  }, ["dataProva"]);
  await mudar("Limpar a data da prova na janela", "estudo", async () => {
    await p.locator("#cfg-prova").click(); await esperar(p, 600);
    await p.locator("#cd-prova").click(); await p.locator('.modal-overlay [data-x="limpar"]').click(); await esperar(p, 300);
    await p.locator('.mm-corpo [data-action="cd-salvar"]').click();
  }, ["dataProva"]);
  await mudar("Meta diária (h)", "estudo", async () => { await p.locator("#cfg-meta-dia-h").fill("3"); }, ["dispDiariaMin", "metaDiariaMin"]);
  await mudar("Meta semanal (min)", "estudo", async () => { await p.locator("#cfg-meta-sem-m").fill("30"); }, ["metaSemanalMin"]);
  await mudar("Meta mensal (h)", "estudo", async () => { await p.locator("#cfg-meta-mes-h").fill("40"); }, ["metaMensalMin"]);
  await mudar("«Sem meta por enquanto» zera as metas", "estudo", async () => { await p.locator("#cfg-meta-pre").click(); }, ["dispDiariaMin", "metaDiariaMin", "metaMensalMin", "metaSemanalMin"]);
  await mudar("Reta final: 60 dias", "estudo", async () => { await p.locator('[data-action="cfg-reta-dias"][data-v="60"]').click(); }, ["retaDias"]);
  await mudar("Dias de estudo: Segunda vira folga", "estudo", async () => { await p.locator(".dia-estudo-chip", { hasText: "Segunda" }).click(); }, ["diasFolga"]);
  await mudar("Ordem do estudo: cursinho", "estudo", async () => { await p.locator('[data-action="cfg-ordem-estudo"][data-v="cursinho"]').click(); }, ["baseEstudo"]);
  await mudar("Revisão de tópicos", "estudo", async () => { await p.locator("#cfg-revtop").click(); }, ["revisaoTopicoAuto"]);
  await mudar("Semáforo: limite «ruim»", "estudo", async () => { await p.locator("#cfg-perf-ruim").fill("55"); }, ["perfRuim"]);
  await mudar("Semáforo: limite «bom»", "estudo", async () => { await p.locator("#cfg-perf-bom").fill("85"); }, ["perfBom"]);
  await mudar("Som do alarme: insistente", "estudo", async () => { await p.locator("#cfg-alarme").click(); await escolha("insistente"); }, ["somAlarme"]);

  // ---------------------------------------------------------------- IA
  await mudar("Provedor: offline", "ia", async () => { await p.locator("#cfg-ia").click(); await escolha("offline"); }, ["iaProvider"]);
  await mudar("Provedor: Gemini", "ia", async () => { await p.locator("#cfg-ia").click(); await escolha("gemini"); }, ["iaProvider"]);
  await mudar("Observação da chave principal (grava ao sair do campo)", "ia", async () => {
    await p.locator('.cfg-chave-nota[data-nota="iaKeyNota"]').fill("conta principal"); await p.locator('.cfg-chave-nota[data-nota="iaKeyNota"]').press("Tab");
  }, ["iaKeyNota"]);
  await mudar("Modelo escolhido + terceira chave + Salvar IA", "ia", async () => {
    await p.locator("#cfg-modelo").click(); const v = await p.locator(".modal-overlay .escolha-item").nth(1).getAttribute("data-v"); await escolha(v);
    await p.locator("#cfg-key3").fill("chave-ficticia-terceira-2222222222222222222222222");
    await p.locator('[data-action="salvar-ia"]').click();
  }, ["iaKeyReservaNota", "iaKeyTerceira", "iaKeyTerceiraNota", "iaModelo"]); // Salvar IA grava as três observações, como antes
  // Defeito antigo (achado na E7): a observação gravava ao sair do campo e o redesenho apagava a chave digitada.
  await mudar("Chave digitada + observação: a chave não se perde e Salvar grava as duas", "ia", async () => {
    await p.locator("#cfg-key2").fill("chave-ficticia-reserva-3333333333333333333333333");
    await p.locator('.cfg-chave-nota[data-nota="iaKeyReservaNota"]').fill("conta reserva"); await p.locator('.cfg-chave-nota[data-nota="iaKeyReservaNota"]').press("Tab");
    await esperar(p, 700);
    ok(`[${cfg.n}] a chave digitada continua no campo depois da observação`, (await p.locator("#cfg-key2").inputValue()) !== "");
    await p.locator('[data-action="salvar-ia"]').click();
  }, ["iaKeyReserva", "iaKeyReservaNota"]);
  await mudar("Tipo da chave: gratuita", "ia", async () => { await p.locator("#cfg-ia-plano").click(); await escolha("gratuito"); }, ["iaPlano", "transcricaoAceiteEm", "transcricaoChavePagaEm"]);
  await mudar("Remover a chave reserva", "ia", async () => { await p.locator('[data-action="limpar-chave"][data-alvo="iaKeyReserva"]').click(); await confirma(true); }, ["iaKeyReserva"]);
  await mudar("Mentor IA age sozinho", "ia", async () => { await p.locator("#cfg-mentor-auto").click(); }, ["mentorAutoSemanal"]);
  await mudar("Explicar sozinha cada erro", "ia", async () => { await p.locator("#cfg-coment-auto").click(); }, ["comentarioAutoErro"]);
  await mudar("IA mais forte no raciocínio", "ia", async () => { await p.locator("#cfg-ia-roteador").click(); }, ["iaRoteador"]);
  await aba("ia");
  await p.locator('[data-action="ir-autonomia"]').click(); await esperar(p, 1100);
  ok(T("«Quanto o Mentor faz sozinho» abre a seção da autonomia no Mentor"), await p.evaluate(() => { const d = document.querySelector('details.mentor-sec[data-sec="autonomia"]'); if (!d || !d.open) return false; const r = d.getBoundingClientRect(); return r.top >= -2 && (r.top < innerHeight / 2 || r.bottom <= innerHeight + 1); }));
  await foto("ia-mentor");

  // ---------------------------------------------------------------- APARÊNCIA
  const outro = cfg.tema === "claro" ? "escuro" : "claro";
  await mudar(`Tema: ${outro}`, "aparencia", async () => { await p.locator(`[data-action="set-tema"][data-tema="${outro}"]`).click(); }, ["tema"]);
  await mudar(`Tema: ${cfg.tema}`, "aparencia", async () => { await p.locator(`[data-action="set-tema"][data-tema="${cfg.tema}"]`).click(); }, ["tema"]);
  await mudar("Paleta: Azul", "aparencia", async () => { await p.locator('[data-action="set-paleta"][data-paleta="azul"]').click(); }, ["paletaCores"]);
  await aba("aparencia");
  const amostras = await p.evaluate(() => [...document.querySelectorAll(".pal-opt")].map((b) => [...b.querySelectorAll(".pal-dupla i")].map((i) => [i.style.getPropertyValue("--c").trim(), i.style.getPropertyValue("--p").trim()])));
  ok(T("paleta: amostras com as cores reais (clara e escura de cada uma)"), amostras.length === 4 && amostras.every((a) => a.length === 2 && a.flat().every(Boolean)) && new Set(amostras.map((a) => a.flat().join())).size === 4, JSON.stringify(amostras));
  await mudar("Cores dos grifos: daltonismo", "aparencia", async () => { await p.locator("#cfg-paleta").click(); await escolha("daltonismo"); }, ["paletaMarcacao"]);
  await mudar("Botões da barra: ocultar um", "aparencia", async () => {
    await p.locator(".cfg-acordeao > summary", { hasText: "Botões da barra" }).click();
    await p.locator("input[data-bv]").first().click();
  }, ["botoesOcultos"]);
  await mudar("Botões da barra: descer um", "aparencia", async () => {
    await p.locator(".cfg-acordeao > summary", { hasText: "Botões da barra" }).click();
    await p.locator('[data-action="nav-down"]:not([disabled])').first().click();
  }, ["ordemNav"]);
  await mudar("Atalho: criar", "aparencia", async () => {
    await p.locator(".cfg-acordeao > summary", { hasText: "Atalhos rápidos" }).click();
    await p.locator("#atl-nome").fill("Meu atalho");
    await p.locator("#atl-tipo").click(); await escolha("disciplina");
    await p.locator("#atl-alvo").click(); const v = await p.locator(".modal-overlay .escolha-item").first().getAttribute("data-v"); await escolha(v);
    await p.locator('[data-action="add-atalho"]').click();
  }, ["atalhos"]);
  await mudar("Atalho: remover", "aparencia", async () => {
    await p.locator(".cfg-acordeao > summary", { hasText: "Atalhos rápidos" }).click();
    await p.locator('[data-action="del-atalho"]').first().click();
  }, ["atalhos"]);
  await mudar("Lembretes: ativar", "aparencia", async () => { await p.locator("#cfg-not-ativar").click(); }, ["notificacoes"]);
  await mudar("Lembretes: aviso diário", "aparencia", async () => { await p.locator("#cfg-not-diario").click(); }, ["notificacoes"]);
  await mudar("Lembretes: horário", "aparencia", async () => { await p.locator("#cfg-not-horario").fill("7h30"); await p.locator("#cfg-not-horario").press("Tab"); }, ["notificacoes"]);
  ok(T("Lembretes: o horário ficou 07:30"), (await p.evaluate(() => window.app.store.get().config.notificacoes.horario)) === "07:30");

  // ---------------------------------------------------------------- DADOS
  await aba("conta");
  await p.locator('[data-action="abrir-dados-concurso"]').click(); await esperar(p, 600);
  ok(T("«Dados do concurso» abre a janela da F73 (cargo, banca…)"), (await p.locator(".mm-corpo .cd-input").count()) >= 4);
  await p.keyboard.press("Escape"); await esperar(p, 400);
  ok(T("Dados: cargo e banca não se repetem na aba"), (await p.locator("#cfg-cargo, #cfg-banca").count()) === 0);
  await mudar("Descartar o PDF ao importar", "conta", async () => { await p.locator("#cfg-descartar-pdf").click(); }, ["descartarPdfAposImport"]);
  await aba("conta");
  await p.locator('[data-action="abrir-dados-regra"]').click(); await esperar(p, 600);
  ok(T("«Regra de aprovação» abre a janela Dados do concurso com a regra aberta"), await p.evaluate(() => !!document.querySelector(".mm-corpo details.cd-regra[open] #cd-min-grupo")));
  await p.locator("#cd-min-grupo").fill("30"); await p.locator('.mm-corpo [data-action="cd-salvar"]').click(); await esperar(p, 1000);
  ok(T("Regra de aprovação grava em concurso.regra (mínimo padrão)"), (await p.evaluate(() => window.app.store.get().concurso.regra?.minGrupo)) === 30);
  ok(T("a linha da regra mostra o resumo"), /30% em cada grupo/.test(await p.locator('.cfg-aba[data-aba="conta"]').innerText()));
  const sync = await p.evaluate(() => ({ conectar: !!document.querySelector('[data-action="nuvem-conectar"]'), estado: document.querySelector('.cfg-aba[data-aba="conta"] .cfg-estado')?.textContent.trim(), conectado: !!window.app.store.get().config.syncNuvem?.conectado }));
  ok(T("Sincronização: estado em uma linha e botão Conectar (só inspecionado, nunca clicado)"), sync.conectar && /Não conectado/.test(sync.estado) && !sync.conectado, JSON.stringify(sync));
  await foto("conta-regra");
  await mudar("Backup: nada grava config ao abrir a aba", "conta", async () => { /* sem ação */ }, []);

  // ---------------------------------------------------------------- SOBRE
  await aba("sobre");
  const sobre = await p.evaluate(() => { const t = document.querySelector('.cfg-aba[data-aba="sobre"]').innerText; return { guia: /Guia do sistema/.test(t), sug: /Enviar sugestão/.test(t), prob: /Relatar um problema/.test(t), versao: /Versão/.test(t), nome: /Phelipe Ribeiro da Silva/.test(t) }; });
  ok(T("Sobre: Guia, sugestão, problema, versão e o nome do desenvolvedor (D-74q)"), Object.values(sobre).every(Boolean), JSON.stringify(sobre));
  await p.locator('.cfg-aba[data-aba="sobre"] [data-action="abrir-guia"]').click(); await esperar(p, 900);
  ok(T("Sobre › Abrir o Guia abre o Guia do sistema"), await p.evaluate(() => /Guia do sistema/i.test(document.body.innerText)));
  await p.keyboard.press("Escape"); await esperar(p, 300);

  ok(T("nenhuma chamada ao cofre/pages.dev"), rede.length === 0, rede.join(","));
  ok(T("sem erro de página"), erros.length === 0, erros.join(" | "));
  await ctx.close();
}
const falhas = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - falhas}/${res.length} OK`);
process.exit(falhas ? 1 : 0);
