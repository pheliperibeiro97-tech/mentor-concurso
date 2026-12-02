// Leitor REAL de .xlsx/.xlsm/.pptx/.csv e limites do zip (v0.24l). Uso: node dev/teste-office-parser.mjs
// Roda em node com um leitor de XML de teste (@xmldom/xmldom, só desenvolvimento); o app usa o do
// navegador. Arquivos em dev/fixtures-office/ (gerados por gerar-office.py / gerar-leitura.py).
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import fs from "node:fs";
import zlib from "node:zlib";
import { DOMParser } from "@xmldom/xmldom";
// silencioso: o XML quebrado é proposital em um dos casos
globalThis.DOMParser = globalThis.DOMParser || class extends DOMParser { constructor() { super({ onError: () => {} }); } };
const aqui = dirname(fileURLToPath(import.meta.url));
const FX = resolve(aqui, "fixtures-office");
const { lerOffice } = await import(pathToFileURL(resolve(aqui, "..", "src/office.js")).href);
const { abrirZip } = await import(pathToFileURL(resolve(aqui, "..", "src/zip.js")).href);
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };
const arq = (nome) => new File([fs.readFileSync(resolve(FX, nome))], nome);
const falha = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };

// Monta um zip (método 8, deflate) com tamanho declarado opcionalmente FALSO.
function montarZip(entradas) {
  const locais = [], centrais = []; let off = 0;
  for (const e of entradas) {
    const nome = Buffer.from(e.nome);
    const dados = e.cru ? e.cru : zlib.deflateRawSync(e.dados);
    const tamReal = e.cru ? e.cru.length : e.dados.length;
    const tamDecl = e.tamDeclarado ?? tamReal;
    const metodo = e.cru ? 0 : 8;
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(metodo, 8); l.writeUInt32LE(dados.length, 18); l.writeUInt32LE(tamDecl, 22); l.writeUInt16LE(nome.length, 26);
    locais.push(l, nome, dados);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(metodo, 10); c.writeUInt32LE(dados.length, 20); c.writeUInt32LE(tamDecl, 24); c.writeUInt16LE(nome.length, 28); c.writeUInt32LE(off, 42);
    centrais.push(c, nome);
    off += 30 + nome.length + dados.length;
  }
  const cd = Buffer.concat(centrais);
  const fim = Buffer.alloc(22); fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(entradas.length, 8); fim.writeUInt16LE(entradas.length, 10); fim.writeUInt32LE(cd.length, 12); fim.writeUInt32LE(off, 16);
  return Buffer.concat([...locais, cd, fim]);
}
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

// ---------- XLSX: fórmulas, datas, %, erro, abas oculta/vazia/sem cabeçalho, gráfico, imagem
{
  const r = await lerOffice(arq("prazos.xlsx"));
  const rot = r.secoes.map((s) => s.rotulo);
  ok(rot.includes("prazos.xlsx · aba «Prazos»") && rot.includes("prazos.xlsx · aba «Oculta» (oculta)") && rot.includes("prazos.xlsx · aba «Sem cabeçalho»"), `abas com origem (${rot.join(" | ")})`);
  const pz = r.secoes.find((s) => /Prazos/.test(s.rotulo)).itens.map((i) => i.texto);
  ok(/^Colunas: Instituto \| Prazo \(anos\)/.test(pz[0]), "cabeçalho reconhecido");
  ok(/Linha 2 · Instituto: Prescrição geral; Prazo \(anos\): 10; Base legal: art\. 205, CC; Vigência desde: 11\/01\/2003; Meses: 120; Taxa: 10%/.test(pz[1]), `data, fórmula com resultado salvo e % (${pz[1]})`);
  ok(/Taxa: 3,5%/.test(pz[2]), "porcentagem com decimal");
  ok(pz.some((t) => /#DIV\/0!/.test(t)), "erro de célula copiado como está");
  ok(r.avisos.some((a) => /^5 fórmulas: usado o resultado salvo no arquivo \(o app não recalcula\); 1 sem resultado ficou em branco\.$/.test(a)), `aviso de fórmulas (${r.avisos[0]})`);
  ok(r.avisos.some((a) => /Aba «Gráfico»: 1 gráfico não lido/.test(a)) && r.avisos.some((a) => /Aba «Vazia»: vazia/.test(a)) && r.avisos.some((a) => /#DIV\/0! ×1/.test(a)), "avisos de gráfico, aba vazia e erros");
  ok(r.imagens.length === 1 && r.imagens[0].local === "aba «Gráfico»", "imagem da aba listada com o local (para a IA)");
  ok(r.secoes.find((s) => /Sem cabeçalho/.test(s.rotulo)).itens[0].texto === "Linha 1: 1 | 2 | 3", "aba sem cabeçalho em «a | b | c»");
}
// ---------- XLSM: macros nunca executadas, só os dados
{
  const r = await lerOffice(arq("prazos-macro.xlsm"));
  ok(r.avisos[0] === "Este arquivo tem macros: foram ignoradas. O app só lê os dados das células e nunca executa macros.", `aviso de macros em primeiro (${r.avisos[0]})`);
  ok(r.secoes.some((s) => s.rotulo === "prazos-macro.xlsm · aba «Prazos»") && !JSON.stringify(r.secoes).includes("AutoOpen"), "lê os dados; o conteúdo da macro não entra");
}
// ---------- PPTX: título, níveis, tabela, notas, slide oculto, gráfico, imagem
{
  const r = await lerOffice(arq("aula-prescricao.pptx"));
  ok(r.secoes.map((s) => s.rotulo).join("|") === "aula-prescricao.pptx · slide 1|aula-prescricao.pptx · slide 2|aula-prescricao.pptx · slide 3|aula-prescricao.pptx · slide 5 (oculto)", "um por slide, com número e oculto marcado");
  const s1 = r.secoes[0].itens.map((i) => i.texto);
  ok(s1[0] === "Título: Prescrição e decadência" && s1.includes("  Atinge direitos subjetivos prestacionais") && s1.some((t) => /^Notas do apresentador: Lembrar/.test(t)), "título, nível do tópico e notas");
  ok(JSON.stringify(r.secoes[1].itens).includes("Admite suspensão | Em regra, não"), "tabela do slide");
  ok(r.avisos.some((a) => /Gráficos não lidos \(slide 3\)/.test(a)) && r.imagens.map((x) => x.local).join(",") === "slide 3,slide 4" && JSON.stringify(r.soImagem) === "[4]", "gráfico avisado; imagens listadas; slide só com imagem");
}
// ---------- CSV
{
  const r = await lerOffice(arq("sumulas.csv"));
  ok(/Linha 2 · Súmula: Súmula 106; Tribunal: STJ/.test(JSON.stringify(r.secoes)) && r.avisos.some((a) => /Windows-1252/.test(a)) && /separador: ponto e vírgula/.test(r.resumo), "CSV Windows-1252 com ponto e vírgula");
}
// ---------- inválidos
{
  const vazio = await falha(() => lerOffice(new File([], "vazio.xlsx")));
  ok(vazio && vazio.code === "ARQ_VAZIO", "arquivo vazio");
  const b = fs.readFileSync(resolve(FX, "prazos.xlsx"));
  const cortado = await falha(() => lerOffice(new File([b.subarray(0, b.length >> 1)], "cortado.xlsx")));
  ok(cortado && cortado.code === "ZIP_INVALIDO", `zip cortado (${cortado && cortado.code})`);
  const lixo = await falha(() => lerOffice(new File([Buffer.alloc(5000, 7)], "lixo.pptx")));
  ok(lixo && lixo.code === "ZIP_INVALIDO", "não é zip");
  // entrada com dados compactados corrompidos (cabeçalho certo, conteúdo estragado)
  const ruim = montarZip([{ nome: "xl/workbook.xml", cru: null, dados: Buffer.from("<x/>") }]);
  const p = ruim.indexOf(Buffer.from("xl/workbook.xml")) + 15; ruim.fill(0xff, p, p + 4);
  const corr = await falha(() => lerOffice(new File([ruim], "corrompido.xlsx")));
  ok(corr && corr.code === "ZIP_INVALIDO", `deflate corrompido (${corr && corr.code} ${corr && corr.message})`);
  const xmlRuim = montarZip([{ nome: "xl/workbook.xml", dados: Buffer.from("<workbook><sheets></workbook>") }]);
  const xr = await falha(() => lerOffice(new File([xmlRuim], "xmlruim.xlsx")));
  ok(xr && xr.code === "ZIP_INVALIDO", `XML interno quebrado (${xr && xr.code})`);
}
// ---------- limites de descompressão (não confia no tamanho declarado)
{
  // 1) uma parte interna que se expande além do limite, DECLARANDO só 100 bytes
  const bomba = montarZip([{ nome: "xl/worksheets/sheet1.xml", dados: Buffer.alloc(60 * 1024 * 1024, 32), tamDeclarado: 100 }]);
  ok(bomba.length < 200 * 1024, `bomba pequena compactada (${bomba.length} bytes)`);
  const z = abrirZip(ab(bomba));
  const antes = process.memoryUsage().arrayBuffers;
  const e1 = await falha(() => z.ler("xl/worksheets/sheet1.xml"));
  ok(e1 && e1.code === "ZIP_EXPANSAO" && /uma parte interna passa de 48 MB/.test(e1.message), `parte interna acima de 48 MB recusada (${e1 && e1.code})`);
  const depois = process.memoryUsage().arrayBuffers;
  ok(depois - antes < 120 * 1024 * 1024, "não guardou o conteúdo inteiro na memória");
  // 2) acumulado do arquivo: várias partes «pequenas» que somadas passam do limite
  const varias = montarZip([1, 2, 3].map((i) => ({ nome: `p${i}.xml`, dados: Buffer.alloc(900 * 1024, 32) })));
  const z2 = abrirZip(ab(varias), { limites: { entrada: 1024 * 1024, arquivo: 2 * 1024 * 1024 } });
  await z2.ler("p1.xml"); await z2.ler("p2.xml");
  const e2 = await falha(() => z2.ler("p3.xml"));
  ok(e2 && e2.code === "ZIP_EXPANSAO" && /no total/.test(e2.message), `limite acumulado do arquivo (${e2 && e2.message})`);
  // 3) planilha-bomba lida pelo leitor de Office: erro claro, nada pendurado
  const wb = '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets></workbook>';
  const rels = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>';
  const planilha = montarZip([{ nome: "xl/workbook.xml", dados: Buffer.from(wb) }, { nome: "xl/_rels/workbook.xml.rels", dados: Buffer.from(rels) }, { nome: "xl/worksheets/sheet1.xml", dados: Buffer.alloc(60 * 1024 * 1024, 32), tamDeclarado: 500 }]);
  const e3 = await falha(() => lerOffice(new File([planilha], "bomba.xlsx")));
  ok(e3 && e3.code === "ZIP_EXPANSAO", `planilha-bomba recusada com mensagem clara (${e3 && e3.message})`);
  // 4) o arquivo seguinte é lido normalmente
  const r = await lerOffice(arq("prazos.xlsx"));
  ok(r.secoes.length >= 3, "depois da recusa, outro arquivo é lido normalmente");
  // 5) parte guardada sem compressão também conta
  const cru = montarZip([{ nome: "a.xml", cru: Buffer.alloc(2 * 1024 * 1024, 32) }]);
  const e5 = await falha(() => abrirZip(ab(cru), { limites: { entrada: 1024 * 1024, arquivo: 4 * 1024 * 1024 } }).ler("a.xml"));
  ok(e5 && e5.code === "ZIP_EXPANSAO", "parte sem compressão acima do limite também é recusada");
}

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-office-parser: ok");
