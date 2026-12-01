// LEITOR SEM IA do PDF exportado pelo Qconcursos («Imprimir» → Salvar como PDF), 01/12/2026.
//
// Formato conferido num PDF real (10 questões, 6 páginas). Particularidades:
//  - o CORPO de cada questão começa em «Ano: 2018 Banca: X Órgão: Y» e traz o enunciado e as
//    alternativas («A texto», «B texto»…);
//  - o CABEÇALHO («1 Q4469692 >Disciplina Assuntos…» + «Prova: …») sai DESLOCADO para o pé da
//    página, depois dos corpos daquela página — então corpo e cabeçalho são casados pela ORDEM;
//  - cada página termina com data/hora, título e endereço do site; uma questão pode continuar na
//    página seguinte (as linhas depois do rodapé, até o próximo «Ano:», são dela);
//  - o gabarito vem no fim: «Respostas» + «1: C 2: C 3: B …».
// Quem chama precisa do texto BRUTO por página: o filtro de linhas repetidas (cabeçalho/rodapé de
// apostila) apaga as alternativas, que se repetem de uma questão para outra.

export const ehQconcursos = (texto) => /qconcursos\.com/i.test(String(texto || "").slice(0, 4000)) && /\bQ\d{5,}\b/.test(texto);

const RE_CORPO = /^Ano:\s*(\d{4})\s+Banca:\s*(.+?)\s+Órgão:\s*(.+)$/;
const RE_CAB = /^(\d{1,4})\s+(Q\d{5,})\b\s*(.*)$/;
const ehRodape = (l) => /^\d{2}\/\d{2}\/\d{4},\s*\d{2}:\d{2}\b/.test(l) || /^https?:\/\/(www\.)?qconcursos\.com/i.test(l) || /^www\.qconcursos\.com$/i.test(l);

// Alternativas no fim do corpo: a última sequência A, B, C… que vai até o final (uma linha que
// começa com «A » no enunciado não engana, porque a sequência precisa seguir até o fim).
function separarAlternativas(linhas) {
  // Certo/Errado: as opções saem como «C Certo» e «E Errado» no fim.
  const n = linhas.length;
  if (n >= 2 && /^C\s+Certo$/i.test(linhas[n - 2]) && /^E\s+Errado$/i.test(linhas[n - 1])) {
    return { enunciado: linhas.slice(0, n - 2), alternativas: ["Certo", "Errado"] };
  }
  const ehLetra = (l, c) => new RegExp(`^${c}(\\s+|$)`).test(l);
  for (let i = linhas.length - 1; i >= 0; i--) {
    if (!ehLetra(linhas[i], "A")) continue;
    const alts = [];
    let esperado = 0;
    let atual = null;
    let ok = true;
    for (let j = i; j < linhas.length; j++) {
      const letra = "ABCDE"[esperado];
      if (letra && ehLetra(linhas[j], letra)) { atual = linhas[j].replace(/^[A-E]\s*/, ""); alts.push(atual); esperado++; continue; }
      if (!alts.length) { ok = false; break; }
      alts[alts.length - 1] = (alts[alts.length - 1] + " " + linhas[j]).trim(); // alternativa em várias linhas
    }
    if (ok && alts.length >= 2) return { enunciado: linhas.slice(0, i), alternativas: alts.map((a) => a.trim()) };
  }
  return { enunciado: linhas, alternativas: [] };
}

// Linhas do PDF quebram no meio da frase («…comercializar» / «os mesmos.»): junta com espaço.
// Mantém a quebra onde começa um item («I.», «II.», «a)»), um comando («Marque…», «Assinale…»)
// ou depois de «:» — e nos versos de poema/texto-base (linha curta sem pontuação final).
function juntarLinhas(linhas) {
  let out = "";
  linhas.forEach((l, i) => {
    if (!i) { out = l; return; }
    const ant = linhas[i - 1];
    const quebra = /^(?:[IVX]{1,4}\.|[a-e]\)|\(\s?[a-e]\s?\)|Marque|Assinale|Considere|Com base|Analise|Leia)/.test(l)
      || /[:.;!?]$/.test(ant) && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ(“"]/.test(l)
      || ant.length < 60 && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ(“"]/.test(l); // verso/linha curta seguida de maiúscula
    out += (quebra ? "\n" : " ") + l;
  });
  return out.replace(/[ \t]+\n/g, "\n").trim();
}

export function parseQconcursos(texto) {
  const linhas = String(texto || "").replace(/\r/g, "").split("\n").map((l) => l.replace(/\s+$/, "").trim());
  const corpos = [];
  const cabs = [];
  const gabarito = {};
  let estado = null; // "corpo" | "cab" | "resp" | "depois-rodape"
  let atual = null;
  for (const l of linhas) {
    if (!l) continue;
    if (/^Respostas$/i.test(l)) { estado = "resp"; continue; }
    if (estado === "resp") {
      const pares = [...l.matchAll(/(\d{1,4})\s*:\s*([A-E]|C|E|Certo|Errado|X)\b/gi)];
      if (pares.length) { for (const m of pares) gabarito[+m[1]] = m[2].toUpperCase(); continue; }
      if (ehRodape(l)) continue;
      estado = null; // o bloco de respostas acabou
    }
    // Rodapé de página: o que vier depois (até o próximo «Ano:» ou cabeçalho) continua a última
    // questão — mesmo que os cabeçalhos da página tenham vindo entre ela e o rodapé.
    if (ehRodape(l)) { estado = atual ? "depois-rodape" : null; continue; }
    const mc = l.match(RE_CORPO);
    if (mc) { atual = { ano: mc[1], banca: mc[2].trim(), orgao: mc[3].trim(), linhas: [] }; corpos.push(atual); estado = "corpo"; continue; }
    const mh = l.match(RE_CAB);
    if (mh) { cabs.push({ numero: +mh[1], codigo: mh[2], linhas: mh[3] ? [mh[3]] : [] }); estado = "cab"; continue; }
    if (estado === "cab") { cabs[cabs.length - 1].linhas.push(l); continue; }
    if ((estado === "corpo" || estado === "depois-rodape") && atual) { atual.linhas.push(l); estado = "corpo"; continue; }
  }
  if (!corpos.length) return [];
  cabs.sort((a, b) => a.numero - b.numero);
  return corpos.map((c, i) => {
    const cab = cabs[i] || null;
    // Cabeçalho: «>Disciplina Assunto , Assunto» … «Prova: …» (com continuação).
    let disciplinaAssunto = "", prova = "";
    if (cab) {
      const txt = cab.linhas.join(" ").replace(/\s+/g, " ").trim();
      const iP = txt.search(/\bProva:/);
      disciplinaAssunto = (iP >= 0 ? txt.slice(0, iP) : txt).replace(/^>\s*/, "").trim();
      prova = iP >= 0 ? txt.slice(iP + 6).trim() : "";
    }
    const { enunciado, alternativas } = separarAlternativas(c.linhas);
    const numero = cab ? cab.numero : i + 1;
    const g = gabarito[numero];
    const ce = alternativas.length === 2 && /^certo$/i.test(alternativas[0]) && /^errado$/i.test(alternativas[1]);
    const base = {
      numero,
      referencia: cab ? cab.codigo : "",
      assunto: disciplinaAssunto,
      banca: c.banca,
      ano: c.ano,
      orgao: prova || c.orgao,
      enunciado: juntarLinhas(enunciado),
    };
    if (ce) return { ...base, ce: true, certo: g === "C" || g === "CERTO" ? true : g === "E" || g === "ERRADO" ? false : null };
    const idx = g ? "ABCDE".indexOf(g) : -1;
    return { ...base, alternativas, gabarito: idx >= 0 && idx < alternativas.length ? idx : null };
  });
}
