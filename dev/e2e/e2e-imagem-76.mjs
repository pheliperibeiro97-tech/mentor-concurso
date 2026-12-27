// Frente 76: imagem na página do Caderno.
// Botão da barra (várias), menu «/», colar print, arrastar e soltar no ponto; tamanho e remover pela barra; Desfazer
// e Refazer; sobrevive a sair e voltar; vai para a impressão; o que não é data:image é tirado; arquivo ruim avisa.
// Uso: node dev/e2e/e2e-imagem-76.mjs [pastaCapturas]
import fs from "node:fs";
import path from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420";
const SAIDA = process.argv[2] || "";
if (SAIDA) fs.mkdirSync(SAIDA, { recursive: true });
let falhas = 0, total = 0;
const ok = (n, c, x = "") => { total++; if (!c) falhas++; console.log(`${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`); };
await Promise.all([{ w: 1366, h: 900, tema: "claro", n: "d-claro" }, { w: 390, h: 844, tema: "escuro", n: "cel-escuro" }].map(async (cfg) => {
  const movel = cfg.w <= 560, T = (s) => `[${cfg.n}] ${s}`;
  const ctx = await abrirPerfil("f76i-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || /^(data|blob):/.test(u) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; p.setDefaultTimeout(10000); const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  const foto = async (n) => { if (SAIDA) await p.screenshot({ path: path.join(SAIDA, `${cfg.n}-${n}.png`) }); };
  // Foto grande e «ruidosa» (não comprime fácil) feita no navegador.
  const foto64 = await p.evaluate((tema) => {
    window.app.store.setConfig({ tema });
    const c = document.createElement("canvas"); c.width = 3000; c.height = 2000; const x = c.getContext("2d");
    for (let i = 0; i < 9000; i++) { x.fillStyle = `hsl(${(i * 47) % 360} 70% ${30 + (i % 40)}%)`; x.fillRect((i * 97) % 3000, (i * 193) % 2000, 60, 40); }
    x.fillStyle = "#fff"; x.font = "bold 220px sans-serif"; x.fillText("Esquema", 900, 1050);
    return c.toDataURL("image/jpeg", 0.95).split(",")[1];
  }, cfg.tema);
  const arq = (name) => ({ name, mimeType: "image/jpeg", buffer: Buffer.from(foto64, "base64") });
  const id = await p.evaluate(async () => {
    const s = window.app.store, cad = s.addCaderno("Penal");
    const r = s.addResumo({ titulo: "Página com imagem", conteudoHTML: "<p>Antes da imagem.</p><p>Depois da imagem.</p>", cadernoId: cad.id });
    localStorage.setItem("mentor_caderno_abertos_v1", JSON.stringify([cad.id])); localStorage.setItem("mentor_resumos_visao", "caderno");
    await s.gravarAgora(); return r.id;
  });
  await p.reload(); await p.waitForTimeout(1800);
  const abrir = async () => {
    await p.evaluate(() => { window.app.navigate("hoje"); window.app.navigate("resumos"); }); await p.waitForSelector(".cad-app");
    await p.evaluate((x) => document.querySelector(`.cad-no-pag[data-id="${x}"]`).click(), id);
    await p.waitForSelector("[data-cad-editor]"); await p.waitForTimeout(500);
  };
  await abrir();
  const ed = p.locator("[data-cad-editor]");
  const n = () => ed.locator("img.rt-img").count();
  const guardado = () => p.evaluate((id) => window.app.store.get().resumos.find((r) => r.id === id).conteudoHTML, id);
  await ed.locator("p").first().click(); await p.keyboard.press("End");
  const escolher = async (fs, acao) => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), acao()]); await fc.setFiles(fs); };
  await escolher([arq("esquema.jpg")], () => p.locator('[data-rt="image"]').click());
  await ed.locator("img.rt-img").waitFor(); await p.waitForTimeout(900);
  let h = await guardado();
  ok(T("botão: entra no ponto do cursor e é gravada"), /Antes da imagem\.<\/p><p><img[^>]+><\/p><p>Depois/.test(h.replace(/src="[^"]+"/, "")), h.replace(/src="[^"]+"/g, "src").slice(0, 160));
  const src = (h.match(/src="([^"]+)"/) || [])[1] || "";
  ok(T("foto de 3000×2000 fica leve"), src.length > 1000 && src.length <= 240000, `${Math.round(src.length / 1024)} mil caracteres`);
  await foto("inserida");
  await ed.locator("img.rt-img").click(); await p.waitForTimeout(200);
  ok(T("clicar mostra os tamanhos"), await p.locator('[data-rt-ctx="imagem"]').isVisible() && await p.locator('[data-rt="img-g"][aria-pressed="true"]').count() === 1);
  await p.locator('[data-rt="img-m"]').click(); await p.waitForTimeout(900);
  h = await guardado();
  ok(T("tamanho Média gravado, sem marca de seleção"), /rt-img-m/.test(h) && !/data-img-sel/.test(h));
  await foto("selecionada");
  await p.locator('[data-rt="img-excl"]').click(); await p.waitForTimeout(300);
  ok(T("remover"), await n() === 0);
  await p.keyboard.press("Control+z"); await p.waitForTimeout(300);
  ok(T("Desfazer devolve a imagem inteira"), await n() === 1 && await ed.locator("img").evaluate((i) => i.complete && i.naturalWidth > 100));
  // Colar print
  const colar = (html) => p.evaluate(async ({ b64, html }) => {
    const ed = document.querySelector("[data-cad-editor]"); const b = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer(); dt.items.add(new File([b], "image.png", { type: "image/jpeg" })); if (html) dt.setData("text/html", html);
    const u = ed.lastElementChild; const r = document.createRange(); r.selectNodeContents(u); r.collapse(false); ed.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    ed.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, { b64: foto64, html });
  await colar(""); await p.waitForFunction(() => document.querySelectorAll("[data-cad-editor] img").length === 2);
  await colar('<meta charset="utf-8"><img src="https://site.exemplo/x.png">'); await p.waitForFunction(() => document.querySelectorAll("[data-cad-editor] img").length === 3);
  ok(T("colar print e imagem copiada de um site"), await n() === 3);
  // Soltar duas
  await p.evaluate(async (b64) => {
    const ed = document.querySelector("[data-cad-editor]"); const b = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer(); for (const k of ["a", "b"]) dt.items.add(new File([b], k + ".jpg", { type: "image/jpeg" }));
    const r = ed.firstElementChild.getBoundingClientRect();
    ed.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + 10, clientY: r.top + 5 }));
  }, foto64);
  await p.waitForFunction(() => document.querySelectorAll("[data-cad-editor] img").length === 5);
  ok(T("soltar várias de uma vez"), await n() === 5);
  // Menu «/»
  await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); const u = document.createElement("p"); u.append(document.createElement("br")); ed.append(u); const r = document.createRange(); r.setStart(u, 0); ed.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
  await p.keyboard.type("/imagem"); await p.waitForTimeout(300);
  await escolher([arq("x.jpg")], () => p.keyboard.press("Enter")); await p.waitForFunction(() => document.querySelectorAll("[data-cad-editor] img").length === 6);
  ok(T("menu «/ imagem»"), !/\/imagem/.test(await ed.innerText()));
  // Arquivo ruim
  await escolher([{ name: "foto.heic", mimeType: "image/heic", buffer: Buffer.from("nada") }], () => p.locator('[data-rt="image"]').click()); await p.waitForTimeout(700);
  ok(T("formato que o aparelho não abre: avisa e não mexe na página"), /HEIC/.test(await p.locator(".toast").allTextContents().then((x) => x.join(" "))) && await n() === 6);
  await p.waitForTimeout(900); await abrir();
  ok(T("sair e voltar: as 6 continuam e carregam"), await n() === 6 && await ed.locator("img").evaluateAll((x) => x.every((i) => i.complete && i.naturalWidth > 100)));
  await foto("reaberta");
  // Página só com imagem, na lista: não é «vazia» e pode ser lida.
  await p.evaluate(async (x) => { const s = window.app.store; const im = document.querySelector("[data-cad-editor] img").outerHTML; s.addResumo({ titulo: "Só imagem", conteudoHTML: `<p>${im}</p>` }); await s.gravarAgora(); localStorage.setItem("mentor_resumos_visao", "lista"); }, id);
  await p.reload(); await p.waitForTimeout(1500); await p.evaluate(() => window.app.navigate("resumos")); await p.waitForTimeout(700);
  const soImg = await p.evaluate(() => [...document.querySelectorAll(".resumo-previa")].map((e) => e.textContent.trim()));
  ok(T("página só com imagem aparece como «1 imagem»"), soImg.includes("1 imagem"), JSON.stringify(soImg));
  await foto("lista");
  const larg = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(T("nada alarga a tela"), larg <= 1, String(larg));
  const san = await p.evaluate(async () => (await import("/src/screens/resumos.js")).sanitize('<p>a<img src="https://x.y/z.png" onerror="alert(1)"><img src="data:image/svg+xml;base64,AAAA"><img src="data:image/png;base64,AAAA" onload="x()" style="position:fixed" class="modal rt-img"></p>'));
  ok(T("só imagem embutida passa, sem eventos nem estilo"), san === '<p>a<img src="data:image/png;base64,AAAA" class="rt-img"></p>', san);
  ok(T("sem erros de página"), !erros.length, erros[0] || "");
  await ctx.close();
}));
console.log(`\n${total - falhas}/${total} OK`); process.exit(falhas ? 1 : 0);
