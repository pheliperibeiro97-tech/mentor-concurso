// Mede o tempo de entrada nas telas com material pesado ligado ao 1º tópico (auditoria 74).
import { abrirPerfil } from "./perfil.mjs"; import { popular } from "./popular.mjs";
const APP = "http://localhost:1420";
const ctx = await abrirPerfil("aud74m-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 900 } });
await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
const p = ctx.pages()[0]; await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
const medir = async (rotulo) => {
  const r = {};
  for (const rota of ["hoje", "correcao", "documentos", "flashcards", "correcao", "simulados", "correcao"]) {
    const ms = await p.evaluate((rota) => { const t0 = performance.now(); window.app.navigate(rota); return Math.round(performance.now() - t0); }, rota);
    (r[rota] ||= []).push(ms); await p.waitForTimeout(300);
  }
  console.log(rotulo, JSON.stringify(r));
};
await medir("leve");
await p.evaluate(() => {
  const st = window.app.store, s = st.get(); const top = s.topicos[0];
  const par = "Art. 1º Texto de apostila sintética sobre o tema, com doutrina e jurisprudência. Questão 1 (Banca X 2020) Assinale a alternativa correta. a) um b) dois c) três d) quatro. Gabarito: B. ";
  for (let i = 0; i < 6; i++) { const paginas = Array.from({ length: 120 }, (_, n) => ({ n: n + 1, texto: par.repeat(30) })); st.addDocumento({ titulo: `Apostila pesada ${i}`, texto: paginas.map((x) => x.texto).join("\n\n"), topicoIds: [top.id], disciplinaId: top.disciplinaId, origem: "importado", paginas }); }
});
await p.waitForTimeout(1500);
await medir("pesado (6 apostilas de 120 pág. no 1º tópico)");
console.log("materiaisDoTopicoParaDiscursiva ms:", await p.evaluate(() => { const st = window.app.store; const id = st.get().topicos[0].id; const t0 = performance.now(); st.materiaisDoTopicoParaDiscursiva(id); return Math.round(performance.now() - t0); }));
await ctx.close();
