// Ponta a ponta: o selo do PDF descartado respeita o vínculo com o arquivo original.
// Antes, «PDF descartado» ficava na lista mesmo depois de vincular o original (o Ler abria o PDF e o selo dizia o contrário).
// Modo desktop por cima (store.podeVincularArquivo) e disco falso, como em e2e-revinculacao-pc.
// Uso: node e2e-selo-pdf-vinculado.mjs [pasta-de-capturas]   (Vite em http://localhost:1420)
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const SAIDA = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-selo-pdf");
fs.mkdirSync(SAIDA, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const ARQ = "C:\\Users\\User\\Materiais\\Aula 07.pdf";

for (const cfg of [{ w: 1366, h: 900, tema: "claro", nome: "desktop-claro" }, { w: 1366, h: 900, tema: "escuro", nome: "desktop-escuro" }, { w: 390, h: 844, tema: "claro", nome: "celular-claro" }]) {
  const movel = cfg.w <= 560;
  const ctx = await abrirPerfil("selopdf-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  await p.evaluate(async ({ tema, ARQ }) => {
    const st = window.app.store; st.setConfig({ tema });
    const s = st.get();
    const disc = s.disciplinas.find((d) => d.nome === "Direito Penal"); const top = s.topicos.find((t) => t.nome === "Teoria do crime");
    const mk = (tit) => { st.addDocumento({ titulo: tit, texto: "Texto de " + tit + ". ".repeat(30), topicoId: top.id, topicoIds: [top.id], disciplinaId: disc.id, origem: "importado", paginas: [{ n: 1, texto: "Página um de " + tit + ". ".repeat(10) }] }); const d = st.get().documentos.find((x) => x.titulo === tit); d.binarioDescartado = true; return d; };
    mk("Direito Penal · Aula 07");
    mk("Direito Penal · Aula 08").caminhoOriginal = "E:\\outro-pc\\Aula 08.pdf"; // vinculado em outro computador, ausente aqui
    const L = await import("/src/arquivos-locais.js");
    localStorage.removeItem("mentor_pdfs_locais_v1");
    const existentes = new Set([ARQ.toLowerCase()]);
    L.definirBackend({ existem: async (cs) => cs.map((c) => existentes.has(c.toLowerCase())), listar: async () => ({ itens: [], truncado: false }) });
    st.podeVincularArquivo = () => true;
  }, { tema: cfg.tema, ARQ });
  // O seletor de arquivo do sistema é trocado pelo escolhido no teste (o resto de vincularArquivoOriginal é o real).
  await p.evaluate(async (ARQ) => {
    const st = window.app.store; const L = await import("/src/arquivos-locais.js");
    await st.situacaoPdfsLocais(); // confere a Aula 08: ausente neste computador
    st.__vincular = st.vincularArquivoOriginal;
    st.vincularArquivoOriginal = async function (id) { L.escolherOpcao(id, ARQ); const d = this.get().documentos.find((x) => x.id === id); if (!d.caminhoOriginal) d.caminhoOriginal = ARQ; return ARQ; };
  }, ARQ);
  await p.evaluate(() => window.app.navigate("documentos")); await p.waitForTimeout(900);
  if (await p.locator('[data-action="doc-grupos-toggle"]', { hasText: "Expandir" }).count()) { await p.click('[data-action="doc-grupos-toggle"]'); await p.waitForTimeout(500); }
  const item = (t) => p.locator(".doc-item", { hasText: t }).first();
  const meta = async (t) => (await item(t).locator(".doc-meta").textContent()).replace(/\s+/g, " ");
  ok(`[${cfg.nome}] descartado sem vínculo: «PDF descartado»`, /PDF descartado/.test(await meta("Aula 07")));
  ok(`[${cfg.nome}] vinculado em outro PC e ausente aqui: «PDF não encontrado aqui»`, /PDF não encontrado aqui/.test(await meta("Aula 08")) && !/PDF descartado/.test(await meta("Aula 08")));
  await item("Aula 07").scrollIntoViewIfNeeded();
  await p.screenshot({ path: path.join(SAIDA, `${cfg.nome}-1-antes.png`) });

  // Vincula a Aula 07 pelo menu ··· (o handler real da tela).
  await item("Aula 07").locator("details.doc-mais:not(.doc-gerar-menu) > summary").click(); await p.waitForTimeout(300);
  await item("Aula 07").locator('[data-action="vincular-original"]').click(); await p.waitForTimeout(900);
  const m7 = await meta("Aula 07");
  ok(`[${cfg.nome}] depois de vincular: «PDF vinculado» e não mais «PDF descartado»`, /PDF vinculado/.test(m7) && !/PDF descartado/.test(m7), m7.slice(0, 120));
  await item("Aula 07").locator("details.doc-mais:not(.doc-gerar-menu) > summary").click(); await p.waitForTimeout(300);
  const rot = await item("Aula 07").locator('[data-action="vincular-original"]').textContent();
  ok(`[${cfg.nome}] o menu passa a dizer «Trocar arquivo vinculado»`, /Trocar arquivo vinculado/.test(rot), rot.trim());
  await p.keyboard.press("Escape");
  await item("Aula 07").scrollIntoViewIfNeeded();
  await p.screenshot({ path: path.join(SAIDA, `${cfg.nome}-2-depois.png`) });
  ok(`[${cfg.nome}] sem erros de script`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// O vincularArquivoOriginal REAL marca o arquivo como conferido aqui (sem isso o menu e o selo dependiam de outra conferência).
{
  const ctx = await abrirPerfil("selopdf-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block" });
  const p = ctx.pages()[0]; await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  const r = await p.evaluate(async () => {
    const st = window.app.store; const id = "doc-teste-selo";
    // escolherArquivo é do persistence; o real abre o diálogo do Tauri. Aqui o estado antes/depois fala por si.
    const antes = st.pdfConferidoAqui(id);
    const L = await import("/src/arquivos-locais.js"); L.escolherOpcao(id, "C:\\x\\a.pdf");
    return { antes, depois: st.pdfConferidoAqui(id) };
  });
  ok("escolherOpcao marca o arquivo como conferido aqui", r.antes === undefined && r.depois === true, JSON.stringify(r));
  await ctx.close();
}

const falhas = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - falhas}/${res.length} ok · capturas em ${SAIDA}`);
process.exit(falhas ? 1 : 0);
