// TEXTO INVISÍVEL EM PDF. Algumas apostilas escondem um texto falso («lorem ipsum») em toda página,
// desenhado com transparência total (`/ca 0` no estado gráfico): não aparece na tela, mas o
// getTextContent do pdf.js o devolve, porque ignora a transparência. Na apostila que revelou o
// problema eram ~34 mil caracteres por página, contra ~2 mil de texto de verdade. Resultado: a
// seleção no leitor pintava texto onde não havia nada, e esse texto falso (cheio de «?») entrava no
// material e fazia o detector de questões cortar tudo.
//
// Como resolve: a lista de operadores da página diz, glifo a glifo, com que transparência e modo de
// renderização cada texto foi desenhado. Os itens do getTextContent saem na MESMA ordem do fluxo de
// conteúdo; alinhando os dois pelos caracteres, cada item sabe se foi desenhado visível.
//
// O que NÃO é tratado como invisível, de propósito:
//  - modo de renderização 3 (texto sem tinta): é a camada de OCR dos PDFs escaneados. Sem ela, o
//    PDF escaneado perderia seleção e extração;
//  - texto branco, minúsculo ou coberto por figura: há título branco sobre faixa escura, e cobrir
//    não é sinal seguro.
// Na dúvida o item fica. Se o alinhamento falhar, nada sai (o comportamento é o de antes).
// Puro: sem pdf.js nem DOM. Quem chama passa a lista de operadores e a tabela OPS.

const LIMIAR_ALFA = 0.02; // abaixo disso a tinta não se vê
const JANELA = 20000;     // até onde procurar o item adiante no fluxo, se não casar na posição

const norm = (s) => String(s || "").normalize("NFKC").replace(/\s+/g, "");

// Caracteres desenhados na ordem do fluxo, cada um com a marca de visível (1) ou não (0).
export function caracteresDesenhados(ops, OPS) {
  const fn = (ops && ops.fnArray) || [], args = (ops && ops.argsArray) || [];
  const empilha = new Set([OPS.save, OPS.paintFormXObjectBegin].filter((x) => x != null));
  const desempilha = new Set([OPS.restore, OPS.paintFormXObjectEnd, OPS.endGroup, OPS.endAnnotation].filter((x) => x != null));
  const mostra = new Set([OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText].filter((x) => x != null));
  // `g` é a transparência herdada dos grupos em volta: um grupo de transparência é pintado inteiro
  // com o `ca` vigente quando é chamado, e lá dentro o `ca`/`CA` recomeçam em 1 (especificação do
  // PDF, 11.6.6). Foi assim que a apostila escondeu o texto: grupo chamado com `ca 0`, texto com `ca 1`.
  // `fora`: texto que o getTextContent não lê (máscara suave, anotação). Nem entra na sequência,
  // senão o alinhamento casaria um item com a cópia dele que está na máscara.
  let st = { ca: 1, CA: 1, tr: 0, g: 1, fora: false };
  const pilha = [];
  let texto = "";
  const vis = [];
  let invisiveis = 0;
  for (let k = 0; k < fn.length; k++) {
    const f = fn[k];
    if (empilha.has(f)) pilha.push({ ...st });
    else if (f === OPS.beginGroup) {
      // Grupo que define uma máscara suave não é pintado: o que está nele só recorta outra coisa.
      const mascara = !!(args[k] && args[k][0] && args[k][0].smask);
      pilha.push({ ...st });
      st = { ...st, g: st.g * st.ca, ca: 1, CA: 1, fora: st.fora || mascara };
    } else if (f === OPS.beginAnnotation) {
      pilha.push({ ...st });
      st = { ...st, fora: true };
    } else if (desempilha.has(f)) st = pilha.length ? pilha.pop() : st;
    else if (f === OPS.setGState) {
      for (const par of (args[k] && args[k][0]) || []) {
        if (!Array.isArray(par)) continue;
        if (par[0] === "ca" && typeof par[1] === "number") st.ca = par[1];
        else if (par[0] === "CA" && typeof par[1] === "number") st.CA = par[1];
      }
    } else if (f === OPS.setTextRenderingMode) {
      const m = args[k] && args[k][0];
      if (typeof m === "number") st.tr = m;
    } else if (mostra.has(f) && !st.fora) {
      const v = visivel(st) ? 1 : 0;
      // showText: [glifos]; as variantes com espaçamento trazem os glifos no último argumento.
      const a = args[k] || [];
      const glifos = Array.isArray(a[a.length - 1]) ? a[a.length - 1] : Array.isArray(a[0]) ? a[0] : [];
      for (const g of glifos) {
        if (!g || typeof g !== "object") continue;
        const c = norm(g.unicode);
        for (let i = 0; i < c.length; i++) vis.push(v);
        texto += c;
        if (!v) invisiveis += c.length;
      }
    }
  }
  return { texto, vis, invisiveis };
}

function visivel({ ca, CA, tr, g }) {
  const modo = tr & 7;
  if (modo === 3 || modo === 7) return true; // camada de OCR: fica (ver o cabeçalho)
  const enche = modo === 0 || modo === 2 || modo === 4 || modo === 6;
  const contorna = modo === 1 || modo === 2 || modo === 5 || modo === 6;
  return (enche && g * ca > LIMIAR_ALFA) || (contorna && g * CA > LIMIAR_ALFA);
}

// Marca cada item do getTextContent: true = foi desenhado invisível. Itens sem texto (marcas de
// conteúdo, espaços) ficam false.
export function marcarInvisiveis(items, desenho) {
  const lista = items || [];
  const fora = lista.map(() => false);
  if (!desenho || !desenho.invisiveis) return fora;
  const { texto, vis } = desenho;
  let p = 0;
  for (let i = 0; i < lista.length; i++) {
    const it = lista[i];
    if (!it || typeof it.str !== "string") continue;
    const chave = norm(it.str);
    if (!chave) continue;
    const em = localizar(texto, chave, p);
    if (em < 0) continue; // não casou: o item fica e o ponteiro não anda
    const fim = Math.min(texto.length, em + chave.length);
    let todos = fim > em;
    for (let j = em; j < fim; j++) if (vis[j]) { todos = false; break; }
    fora[i] = todos;
    p = fim;
  }
  // Espaços e quebras (item sem letra) entre dois invisíveis também saem: senão sobram blocos de
  // seleção soltos na margem, onde o texto escondido estava.
  const comTexto = lista.map((it) => !!(it && typeof it.str === "string" && norm(it.str)));
  let anterior = -1;
  const proximo = new Array(lista.length).fill(-1);
  for (let i = lista.length - 1, prox = -1; i >= 0; i--) { proximo[i] = prox; if (comTexto[i]) prox = i; }
  for (let i = 0; i < lista.length; i++) {
    if (comTexto[i]) { anterior = i; continue; }
    const it = lista[i];
    if (!it || typeof it.str !== "string") continue; // marca de conteúdo: fica
    if (anterior >= 0 && fora[anterior] && (proximo[i] < 0 || fora[proximo[i]])) fora[i] = true;
  }
  return fora;
}

// Onde o item começa no fluxo, a partir de `p`. Primeiro inteiro; senão por âncoras (começo, meio,
// fim), porque o getTextContent e a lista de operadores às vezes traduzem o mesmo glifo de jeitos
// diferentes (na apostila, a ligadura «ffi» saía «g» num e «ffi» no outro). -1 = não achou.
const ANCORA = 10;
function localizar(texto, chave, p) {
  const ok = (x) => x >= 0 && x - p <= JANELA;
  if (texto.startsWith(chave, p)) return p;
  const exato = texto.indexOf(chave, p);
  if (ok(exato)) return exato;
  if (chave.length < ANCORA * 2) return -1;
  for (const de of [0, chave.length - ANCORA, (chave.length - ANCORA) >> 1]) {
    const x = texto.indexOf(chave.slice(de, de + ANCORA), p);
    if (ok(x) && x - de >= p - 1) return Math.max(p, x - de);
  }
  return -1;
}

// Os itens desenhados visíveis (atalho: sem texto invisível na página, devolve a mesma lista).
export function semInvisiveis(items, ops, OPS) {
  const desenho = caracteresDesenhados(ops, OPS);
  if (!desenho.invisiveis) return items;
  // Página sem NENHUM caractere visível (página-imagem cuja camada de OCR foi feita com transparência
  // em vez do modo 3): o texto escondido é o único texto dela e tem de continuar selecionável.
  if (!desenho.vis.some((v, i) => v && /\S/.test(desenho.texto[i]))) return items;
  const fora = marcarInvisiveis(items, desenho);
  return fora.some(Boolean) ? items.filter((_, i) => !fora[i]) : items;
}

// Para a camada de texto do leitor: o conteúdo de texto da página sem o invisível. Pede a lista de
// operadores sem anotações (o getTextContent também não as lê, e sai mais barato). Se algo falhar,
// devolve o conteúdo como veio: a camada de antes é melhor que nenhuma.
export async function textoVisivelDaPagina(page, pdfjs, tc) {
  const conteudo = tc || (await page.getTextContent());
  try {
    const modo = pdfjs.AnnotationMode ? { annotationMode: pdfjs.AnnotationMode.DISABLE } : {};
    const ops = await page.getOperatorList(modo);
    const items = semInvisiveis(conteudo.items, ops, pdfjs.OPS);
    return items === conteudo.items ? conteudo : { ...conteudo, items };
  } catch (_) {
    return conteudo;
  }
}
