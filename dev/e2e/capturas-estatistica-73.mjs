// Frente 73, E9 (correção): capturas da fonte «Estatística do cursinho» na janela «Relevância».
// node capturas-estatistica-73.mjs <saida> [p|g]
// s1 sem material com estatística · s2 com um material reconhecido sozinho · s3 o painel aberto ·
// s4 um material que não tem estatística (sem IA: a captura não sai para a rede) · s5 um arquivo importado.
import { abrirPerfil } from "./perfil.mjs"; import path from "node:path"; import fs from "node:fs"; import os from "node:os";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande } from "./editais-73.mjs";
const APP = "http://localhost:1420"; const SAIDA = process.argv[2]; const SO = process.argv[3] || "";
if (!SAIDA) { console.error("informe a pasta de saída"); process.exit(1); }
fs.mkdirSync(SAIDA, { recursive: true });

// Texto de um «raio-x da banca»: por disciplina, um título numerado em caixa alta e os temas com o percentual
// (com casa decimal no material da Biblioteca; inteiro, «38%», no arquivo importado).
export const textoEstatistica = (s, porDisc = 3, dec = true) => s.disciplinas.slice(0, 3).map((d, i) => [
  `${i + 1}. ${d.nome.toUpperCase()}`,
  ...s.topicos.filter((t) => t.disciplinaId === d.id).slice(0, porDisc).map((t, k) => `| ${t.nome} | ${[38, 27, 14, 9][k] || 5}${dec ? ",50" : ""}% |`),
].join("\n")).join("\n\n");

async function sessao({ w, h, tema }, edital) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("capestat73-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; await p.goto(APP + "/"); await p.waitForTimeout(2500);
  if (edital === "p") { await popular(p); await p.evaluate(montarPequeno); } else await p.evaluate(montarGrande);
  await p.evaluate((tema) => window.app.store.setConfig({ tema }), tema);
  await p.evaluate(() => window.app.navigate("edital")); await p.waitForTimeout(1200);
  return { ctx, p };
}
const clicar = async (p, sel) => { const l = p.locator(sel).first(); try { if (await l.count()) { await l.click({ timeout: 4000 }); await p.waitForTimeout(700); return true; } console.log("  sem", sel); } catch (e) { console.log("  falhou", sel); } return false; };
const abrirRelevancia = async (p) => {
  if (!(await p.locator('[data-action="modo-estrutura"]').count())) await clicar(p, '[data-action="ddx-voltar"]');
  await clicar(p, '[data-action="modo-estrutura"]');
  return (await clicar(p, ".ed-barra-73 .ed-mais > summary")) && (await clicar(p, '.doc-mais-pop [data-action="abrir-relevancia"]'));
};
// Rola a janela até a linha da estatística, para ela aparecer inteira com o painel.
const irParaFonte = async (p) => { await p.evaluate(() => { const l = [...document.querySelectorAll(".rj-fonte")].find((x) => /Estatística/.test(x.textContent)); if (l) l.scrollIntoView({ block: "start" }); }); await p.waitForTimeout(300); };

const CONFIGS = [
  { nome: "claro", w: 1366, h: 900, tema: "claro" },
  { nome: "escuro", w: 1366, h: 900, tema: "escuro" },
  { nome: "celular", w: 390, h: 844, tema: "claro" },
];
for (const edital of SO ? [SO] : ["p", "g"]) {
  for (const cfg of CONFIGS) {
    const pre = `${edital === "g" ? "grande" : "pequeno"}-${cfg.nome}`;
    const { ctx, p } = await sessao(cfg, edital);
    const capTela = async (n) => { await p.screenshot({ path: path.join(SAIDA, `${pre}-${n}.png`) }); };
    if (await abrirRelevancia(p)) { await irParaFonte(p); await capTela("s1-sem-material"); await p.keyboard.press("Escape"); await p.waitForTimeout(400); }
    // Um material com a estatística na Biblioteca (reconhecido sozinho) e outro sem estatística nenhuma.
    await p.evaluate((fn) => {
      const st = window.app.store; const s = st.get();
      const texto = new Function("return " + fn)()(s);
      s.documentos.push({ id: "doc_estat", titulo: "Raio-x da banca", criadoEm: new Date().toISOString(), texto, paginas: [{ n: 1, texto }] });
      const outro = "Apostila de revisão.\nCapítulo 1. Conceitos iniciais e exemplos.\nCapítulo 2. Exercícios.";
      s.documentos.push({ id: "doc_sem", titulo: "Apostila de revisão", criadoEm: new Date().toISOString(), texto: outro, paginas: [{ n: 1, texto: outro }] });
      window.app.navigate("edital");
    }, textoEstatistica.toString());
    await p.waitForTimeout(900);
    if (await abrirRelevancia(p)) {
      await irParaFonte(p); await capTela("s2-reconhecido");
      if (await clicar(p, '[data-action="rj-estat"]')) {
        await irParaFonte(p); await capTela("s3-painel");
        if (await clicar(p, '[data-action="rj-estat-biblioteca"]')) {
          await p.evaluate(() => { document.querySelectorAll(".modal .escolha-grupo").forEach((d) => (d.open = true)); });
          await clicar(p, '.modal [data-v="doc_sem"]');
          await p.waitForTimeout(800);
          await irParaFonte(p); await capTela("s4-nao-reconhecido");
        }
        const arq = path.join(os.tmpdir(), "estatistica-cursinho.txt");
        fs.writeFileSync(arq, await p.evaluate((fn) => new Function("return " + fn)()(window.app.store.get(), 2, false), textoEstatistica.toString()));
        const inp = p.locator(".rj-estat-arq");
        if (await inp.count()) { await inp.setInputFiles(arq); await p.waitForTimeout(1500); await irParaFonte(p); await capTela("s5-arquivo"); }
      }
    }
    await ctx.close();
    console.log("ok", pre);
  }
}
