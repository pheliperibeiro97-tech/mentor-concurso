// Ponta a ponta: PDFs dos materiais POR COMPUTADOR (Configurações › Dados & concurso e o leitor).
// O navegador não é o app de computador: o teste liga o modo desktop por cima (store.podeVincularArquivo),
// troca a leitura do disco por um disco falso e usa dados sintéticos. A leitura real dos bytes do PDF
// (comandos Rust) NÃO é exercitada aqui; ver o roteiro no app instalado no relatório da frente.
// Uso: node e2e-revinculacao-pc.mjs [pasta-de-capturas]   (Vite em http://localhost:1420)
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const SAIDA = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-revinculacao");
fs.mkdirSync(SAIDA, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const OD = "C:\\Users\\User\\OneDrive - TJSP";
const ARQUIVOS = [OD + "\\CURSINHO_COMPLETO\\Direito Penal\\Aula 07.pdf", OD + "\\CURSINHO_COMPLETO\\Direito Penal\\Aula 08.pdf"];

async function sessao({ w = 1366, h = 768, tema = "claro" } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("revinc-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  await p.evaluate(async ({ tema, ARQUIVOS }) => {
    const st = window.app.store;
    st.setConfig({ tema });
    const s = st.get();
    const disc = s.disciplinas.find((d) => d.nome === "Direito Penal"); const top = s.topicos.find((t) => t.nome === "Teoria do crime");
    const mk = (tit, cam) => { st.addDocumento({ titulo: tit, texto: "Texto de " + tit + ". ".repeat(30), topicoId: top.id, topicoIds: [top.id], disciplinaId: disc.id, origem: "importado", paginas: [{ n: 1, texto: "Texto da página um de " + tit + ". ".repeat(10) }] }); const novo = st.get().documentos.find((d) => d.titulo === tit); novo.caminhoOriginal = cam; };
    mk("Direito Penal · Aula 07", "E:\\felip\\Documents\\CURSINHO_COMPLETO\\Direito Penal\\Aula 07.pdf");
    mk("Direito Penal · Aula 08", "E:\\felip\\Documents\\CURSINHO_COMPLETO\\Direito Penal\\Aula 08.pdf");
    mk("Direito Penal · Aula 09 (não está nesta máquina)", "E:\\felip\\Documents\\CURSINHO_COMPLETO\\Direito Penal\\Aula 09.pdf");
    // Modo «computador» e disco falso: só existem as aulas 07 e 08, e só dentro do OneDrive desta máquina.
    const L = await import("/src/arquivos-locais.js");
    window.__L = L; localStorage.removeItem("mentor_raizes_materiais_v1"); localStorage.removeItem("mentor_pdfs_locais_v1");
    const existentes = new Set(ARQUIVOS.map((a) => a.toLowerCase()));
    L.definirBackend({ existem: async (cs) => cs.map((c) => existentes.has(c.toLowerCase())), listar: async (pasta) => ({ itens: ARQUIVOS.filter((a) => a.toLowerCase().startsWith(pasta.toLowerCase())).map((caminho) => ({ caminho, tamanho: 1 })), truncado: false }) });
    st.podeVincularArquivo = () => true;
    st.podeTerPdf = () => true;
    st.adicionarRaizMateriais = async () => { const pasta = "C:\\Users\\User\\OneDrive - TJSP\\CURSINHO_COMPLETO"; L.adicionarRaiz(pasta); return pasta; };
  }, { tema, ARQUIVOS });
  await p.waitForTimeout(500);
  return { ctx, p, erros };
}

for (const cfg of [{ w: 1366, h: 900, tema: "claro", nome: "desktop-claro" }, { w: 1366, h: 900, tema: "escuro", nome: "desktop-escuro" }, { w: 390, h: 844, tema: "claro", nome: "celular-claro" }]) {
  const { ctx, p, erros } = await sessao(cfg);
  await p.evaluate(() => window.app.navigate("config", { aba: "conta" })); await p.waitForTimeout(1200);
  const cartao = p.locator("#cfg-pdfs-pc");
  ok(`[${cfg.nome}] o cartão aparece em Dados & concurso`, (await cartao.count()) === 1);
  await cartao.scrollIntoViewIfNeeded();
  let status = await p.textContent("#cfg-pdfs-status");
  ok(`[${cfg.nome}] antes de indicar a pasta: 0 de 3 achados`, /0 de 3/.test(status) && /adicione a pasta/.test(status), status.trim().slice(0, 120));
  ok(`[${cfg.nome}] «Reencontrar» começa desligado, sem pasta`, await p.locator('[data-action="reencontrar-pdfs"]').isDisabled());
  await cartao.screenshot({ path: path.join(SAIDA, `${cfg.nome}-1-antes.png`) });

  await p.click('[data-action="adicionar-pasta-materiais"]'); await p.waitForTimeout(1200);
  ok(`[${cfg.nome}] a pasta aparece na lista`, (await p.locator("#cfg-pdfs-pc .cfg-pastas li").count()) === 1);
  status = await p.textContent("#cfg-pdfs-status");
  ok(`[${cfg.nome}] só pelo caminho refeito, as 2 aulas existentes são achadas (2 de 3)`, /2 de 3/.test(status) && /1 ainda não foi encontrado/.test(status), status.trim().slice(0, 140));
  await p.locator("#cfg-pdfs-pc details summary").click();
  ok(`[${cfg.nome}] «Ver quais não foram encontrados» lista a aula que não existe aqui`, /Aula 09/.test(await p.textContent("#cfg-pdfs-pc .cfg-pdfs-faltam")));
  await cartao.scrollIntoViewIfNeeded();
  await cartao.screenshot({ path: path.join(SAIDA, `${cfg.nome}-2-com-pasta.png`) });

  await p.click('[data-action="reencontrar-pdfs"]'); await p.waitForTimeout(1200);
  const resu = await p.textContent("#cfg-pdfs-resultado");
  ok(`[${cfg.nome}] «Reencontrar» diz o que achou e o que falta`, /Nenhum PDF novo/.test(resu) && /1 não foi encontrado nestas pastas/.test(resu), resu.trim().slice(0, 160));
  await cartao.screenshot({ path: path.join(SAIDA, `${cfg.nome}-3-reencontrar.png`) });

  // Nada disso entra no estado que sincroniza: o caminho de referência continua o da máquina de origem.
  const refs = await p.evaluate(() => window.app.store.get().documentos.filter((d) => /Aula 0[789]/.test(d.titulo)).map((d) => d.caminhoOriginal));
  ok(`[${cfg.nome}] o caminho sincronizado não foi alterado`, refs.length === 3 && refs.every((r) => r.startsWith("E:\\felip\\")), JSON.stringify(refs).slice(0, 80));
  const achadosLocais = await p.evaluate(() => localStorage.getItem("mentor_pdfs_locais_v1"));
  ok(`[${cfg.nome}] o que foi achado fica só neste aparelho (localStorage)`, !!achadosLocais && /CURSINHO_COMPLETO/.test(achadosLocais));
  const noEstado = await p.evaluate(() => JSON.stringify(window.app.store.get()).includes("OneDrive - TJSP"));
  ok(`[${cfg.nome}] o caminho desta máquina NÃO entra no estado do app`, !noEstado);

  // Remover a pasta volta ao começo.
  await p.click("#cfg-pdfs-pc .cfg-pastas button"); await p.waitForTimeout(1000);
  ok(`[${cfg.nome}] remover a pasta tira da lista`, (await p.locator("#cfg-pdfs-pc .cfg-pastas li").count()) === 0);
  ok(`[${cfg.nome}] sem erros de script`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// Leitor: material vinculado em outra máquina e ainda sem a pasta daqui.
{
  const { ctx, p, erros } = await sessao({ w: 1366, h: 800, tema: "claro" });
  await p.evaluate(() => window.app.navigate("documentos")); await p.waitForTimeout(900);
  if (await p.locator('[data-action="doc-grupos-toggle"]', { hasText: "Expandir" }).count()) { await p.click('[data-action="doc-grupos-toggle"]'); await p.waitForTimeout(500); }
  await p.locator(".doc-item", { hasText: "Aula 07" }).first().locator(".doc-ler").click();
  await p.waitForSelector(".leitor"); await p.waitForTimeout(400);
  await p.click('.leitor-modo [data-modo="pdf"]'); await p.waitForTimeout(1200);
  const msg = await p.textContent(".leitor-pdf-msg");
  ok("leitor: sem a pasta, explica que o PDF não foi encontrado neste computador", /não foi encontrado neste computador/.test(msg), msg.trim().slice(0, 120));
  ok("leitor: oferece indicar a pasta dos materiais", (await p.locator("[data-indicar-pasta]").count()) === 1);
  ok("leitor: e continua oferecendo o texto", (await p.locator('.leitor-pdf-msg [data-modo="texto"]').count()) === 1);
  await p.screenshot({ path: path.join(SAIDA, "leitor-sem-pasta.png") });
  await p.click("[data-indicar-pasta]"); await p.waitForTimeout(1200);
  const guardada = await p.evaluate(() => JSON.parse(localStorage.getItem("mentor_raizes_materiais_v1") || "[]"));
  ok("leitor: indicar a pasta guarda a pasta neste aparelho", guardada.length === 1, JSON.stringify(guardada));
  ok("leitor: sem erros de script", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const falhas = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - falhas} OK, ${falhas} FALHA · capturas em ${SAIDA}`);
process.exit(falhas ? 1 : 0);
