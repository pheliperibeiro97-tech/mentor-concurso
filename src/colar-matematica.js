// COLAR FÓRMULAS (v0.27b). O Caderno recebia fórmulas coladas de três jeitos, todos ruins:
//   • do Word, a equação vem em OMML dentro de um comentário condicional (<!--[if gte msEquation 12]>)
//     com uma imagem de reserva; o limpador apagava os dois e a equação SUMIA;
//   • do ChatGPT, do Gemini e de sites com KaTeX/MathJax, vem a mesma fórmula duas vezes (MathML
//     escondido + camada visual) e saía «M=C(1+i)nM=C(1+i)n», sem expoente;
//   • da Wikipédia, vinha o LaTeX junto: «A=πr2{\displaystyle A=\pi r^{2}}».
// Aqui as três formas (OMML, MathML e LaTeX simples em texto) viram texto do editor: letras,
// símbolos Unicode (−, ±, √, ∑…) e <sup>/<sub>. Fração vira «a/b» (com parênteses quando precisa).
// Não desenha a fórmula em duas dimensões: o editor é de texto; o objetivo é colar e ler certo.
// Medido com o que o Word e o navegador põem de verdade na área de transferência (e2e-v027).

const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Letras matemáticas (𝑥, 𝐀, 𝔽…) viram letras comuns: a fonte do app não tem esses caracteres e a
// busca não os acharia. Só esse bloco: NFKC no texto todo trocaria também ² por 2.
export const normalizarLetrasMat = (s) => String(s).replace(/[\u{1D400}-\u{1D7FF}\u210E]/gu, (c) => c.normalize("NFKC"));

// ---------- Tokens de uma linha de fórmula ----------
// { tipo: "x" | "op" | "abre" | "fecha" | "esp", h: html, txt: texto do operador }
const ESPACADO = new Set([..."=≠≈≡≅∼<>≤≥≪≫+−±∓×÷→←↔⇒⇐⇔⟹⟺∈∉∋⊂⊃⊆⊇⊄∪∩∧∨⊻·⋅∙∴∵"]);
const ABRE = new Set([..."([{⟨⌊⌈"]);
const FECHA = new Set([...")]}⟩⌋⌉"]);
const INVISIVEIS = /[\u2061-\u2064\u200b\u200c\u200d]/g;

function tokensDeTexto(txt, { texto = false } = {}) {
  const out = [];
  const s = normalizarLetrasMat(String(txt || "")).replace(INVISIVEIS, "").replace(/\u00a0/g, " ");
  if (texto) return s ? [{ tipo: "x", h: escH(s) }] : [];
  for (const ch of s) {
    const c = ch === "-" ? "−" : ch === "*" ? "·" : ch;
    if (ESPACADO.has(c) || c === "," || c === ";") out.push({ tipo: "op", txt: c, h: escH(c) });
    else if (ABRE.has(c)) out.push({ tipo: "abre", h: escH(c) });
    else if (FECHA.has(c)) out.push({ tipo: "fecha", h: escH(c) });
    else if (/\s/.test(c)) out.push({ tipo: "esp" });
    else {
      const ult = out[out.length - 1];
      if (ult && ult.tipo === "x" && ult.solto) ult.h += escH(c);
      else out.push({ tipo: "x", solto: true, h: escH(c) });
    }
  }
  return out;
}
const x = (h) => ({ tipo: "x", h });
// Junta os tokens com espaço em volta dos operadores (« = », « + »), menos o sinal no começo ou
// logo depois de outro operador ou de «(» (o «−» de «−b» e de «= −3»). Compacto (expoente e
// índice): sem espaço em volta dos operadores («i=1», «x→0»).
export function juntar(tokens, compacto = false) {
  let s = "";
  let prev = null;
  for (const t of tokens) {
    if (!t) continue;
    if (t.tipo === "esp") { if (s && !s.endsWith(" ") && !(prev && prev.tipo === "abre")) s += " "; continue; }
    if (!t.h) continue;
    if (t.tipo === "op") {
      if (t.txt === "," || t.txt === ";") s = s.replace(/ +$/, "") + t.h + " ";
      else {
        const unario = !prev || prev.tipo === "op" || prev.tipo === "abre";
        s = unario ? s + t.h : compacto ? s.replace(/ +$/, "") + t.h : s.replace(/ +$/, "") + " " + t.h + " ";
      }
    } else {
      if (t.tipo === "fecha" && prev && prev.tipo !== "op") s = s.replace(/ +$/, "");
      s += t.h;
    }
    prev = t;
  }
  return s.replace(/ {2,}/g, " ").replace(/^ +| +$/g, "");
}
const jc = (t) => juntar(t, true);
const semTags = (h) => h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
// Parênteses só quando o pedaço não é «atômico» (um número, uma letra, x², ou já entre parênteses).
// v0.27e (auditoria do #140): chave horizontal com rótulo (\underbrace{a+b}_{n}) → «(a + b) [n]».
// Antes o rótulo virava índice do último símbolo («a + bₙ»), o que muda a matemática.
// Chaves horizontais (sobre e sob o termo), nas formas do OMML.
const CHAVE_H = /^[\u23DE\u23DF\uFE37\uFE38\u23DC\u23DD\u23B4\u23B5]$/;
function soChave(lim) { return !!lim && CHAVE_H.test((lim.textContent || "").trim()); }
// Se o nó é uma chave sobre ou sob um termo, devolve o m:e do termo; senão, null.
function termoDaChave(no) {
  const nome = no.localName.toLowerCase();
  if (nome === "m:groupchr") return filhoOm(no, "m:e");
  if (nome === "m:acc") { const pr = filhoOm(no, "m:accpr"); const ch = pr && filhoOm(pr, "m:chr"); const v = ch && (ch.getAttribute("m:val") || ch.getAttribute("val")); return v && CHAVE_H.test(v) ? filhoOm(no, "m:e") : null; }
  if ((nome === "m:limlow" || nome === "m:limupp") && soChave(filhoOm(no, "m:lim"))) return filhoOm(no, "m:e");
  return null;
}
function comRotulo(corpo, rotulo) {
  const r = String(rotulo || "").trim();
  return r ? `${par(corpo)} [${r}]` : corpo;
}
function par(h) {
  const t = semTags(h).trim();
  if (!t) return h;
  if (/^(\d+([.,]\d+)?|\p{L})[!′]*$/u.test(t)) return h;
  if (/^(\d+|\p{L})<su[pb]>[^<]*<\/su[pb]>$/u.test(h.trim())) return h;
  if (/^\(.*\)$/.test(t) && equilibrado(t.slice(1, -1))) return h;
  return `(${h})`;
}
function equilibrado(t) { let n = 0; for (const c of t) { if (c === "(") n++; else if (c === ")" && --n < 0) return false; } return n === 0; }
// Expoente/índice vai no último token (inclusive num «)», como em (1 + i)ⁿ).
function anexar(tokens, tag, h) {
  if (!h) return tokens;
  const ult = [...tokens].reverse().find((t) => t.h);
  if (ult) ult.h += `<${tag}>${h}</${tag}>`;
  else tokens.push(x(`<${tag}>${h}</${tag}>`));
  if (ult && ult.tipo === "op") ult.tipo = "x";
  return tokens;
}
const RAIZ = { 2: "√", 3: "∛", 4: "∜" };
const raiz = (indice, h) => {
  const i = semTags(indice || "").trim();
  const sinal = !i || i === "2" ? "√" : RAIZ[i] || `<sup>${indice}</sup>√`;
  return sinal + par(h);
};
// Acento sobre a letra: caractere combinante (x̄, v⃗, x̂). Barra vale para todas as letras.
const ACENTO = { "¯": "\u0304", "‾": "\u0305", "̅": "\u0305", "ˉ": "\u0304", "^": "\u0302", "ˆ": "\u0302", "~": "\u0303", "˜": "\u0303", "→": "\u20d7", "⃗": "\u20d7", "˙": "\u0307", "¨": "\u0308", "ˇ": "\u030c", "´": "\u0301", "`": "\u0300", "̂": "\u0302", "̃": "\u0303", "̄": "\u0304", "̇": "\u0307" };
function acentuar(h, ac) {
  const comb = ACENTO[ac] || (/[\u0300-\u036f\u20d0-\u20ff]/.test(ac) ? ac : "");
  if (!comb) return h;
  const t = semTags(h);
  if (h !== escH(t)) return h + escH(ac);
  const todas = comb === "\u0304" || comb === "\u0305" || comb === "\u0332";
  if (todas) return [...t].map((c) => escH(c) + comb).join("");
  return escH(t) + comb;
}
const OPERADORES_GRANDES = /^[∑∏∐∫∬∭∮⋃⋂⋁⋀]$|^(lim|max|min|sup|inf|det|lim sup|lim inf)$/;

// ---------- MathML (KaTeX, MathJax, Wikipédia) ----------
const filhosEl = (el) => [...el.children];
const nomeDe = (el) => (el.localName || el.nodeName || "").toLowerCase().replace(/^.*:/, "");
function mmLinha(el) { return filhosEl(el).flatMap(mm); }
// ∑, ∫, lim com índices em linha (KaTeX em texto corrido usa msubsup): o termo vem depois de um espaço.
const depoisDeGrande = (base, tokens) => (base && OPERADORES_GRANDES.test((base.textContent || "").replace(INVISIVEIS, "").trim()) ? [...tokens, { tipo: "esp" }] : tokens);
function mm(el) {
  const n = nomeDe(el);
  const txt = () => el.textContent || "";
  switch (n) {
    case "annotation": case "annotation-xml": case "mphantom": case "none": case "mprescripts": return [];
    case "semantics": { const f = filhosEl(el).find((c) => !/^annotation/.test(nomeDe(c))); return f ? mm(f) : []; }
    case "mi": case "mn": {
      const t = normalizarLetrasMat(txt().trim());
      return FUNCOES.has(t) ? [x(escH(t)), { tipo: "esp" }] : [x(escH(t))];
    }
    case "mtext": case "ms": return tokensDeTexto(txt(), { texto: true });
    case "mspace": { const w = parseFloat(el.getAttribute("width") || "0"); return w >= 0.2 ? [{ tipo: "esp" }] : []; }
    case "mo": {
      if (txt().trim() === "⁡") return [{ tipo: "esp" }]; // «aplicação de função»: sen x
      const t = normalizarLetrasMat(txt().trim()).replace(INVISIVEIS, "");
      if (!t) return [];
      const c = t === "-" ? "−" : t;
      if (ABRE.has(c)) return [{ tipo: "abre", h: escH(c) }];
      if (FECHA.has(c)) return [{ tipo: "fecha", h: escH(c) }];
      if (ESPACADO.has(c) || c === "," || c === ";") return [{ tipo: "op", txt: c, h: escH(c) }];
      return [x(escH(c))];
    }
    case "msup": { const [b, s] = filhosEl(el); return depoisDeGrande(b, anexar(b ? mm(b) : [], "sup", s ? jc(mm(s)) : "")); }
    case "msub": { const [b, s] = filhosEl(el); return depoisDeGrande(b, anexar(b ? mm(b) : [], "sub", s ? jc(mm(s)) : "")); }
    case "msubsup": { const [b, s, p] = filhosEl(el); return depoisDeGrande(b, anexar(anexar(b ? mm(b) : [], "sub", s ? jc(mm(s)) : ""), "sup", p ? jc(mm(p)) : "")); }
    case "mfrac": {
      const [a, b] = filhosEl(el).map((c) => juntar(mm(c)));
      const lt = (el.getAttribute("linethickness") || "").trim();
      if (/^0(\.0+)?([a-z%]*)$/i.test(lt)) return [x(`${a || ""}, ${b || ""}`)];
      return [x(`${par(a || "")}/${par(b || "")}`)];
    }
    case "msqrt": return [x(raiz("", juntar(mmLinha(el))))];
    case "mroot": { const [b, i] = filhosEl(el); return [x(raiz(i ? juntar(mm(i)) : "", b ? juntar(mm(b)) : ""))]; }
    case "munder": case "mover": case "munderover": {
      const [b, p1, p2] = filhosEl(el);
      const base = b ? mm(b) : [];
      const bt = semTags(juntar(base)).trim();
      const sob = n === "mover" ? "" : p1 ? jc(mm(p1)) : "";
      const sobre = n === "mover" ? (p1 ? jc(mm(p1)) : "") : n === "munderover" && p2 ? jc(mm(p2)) : "";
      if (n === "mover" && p1 && (el.getAttribute("accent") === "true" || ACENTO[semTags(sobre).trim()] !== undefined)) {
        return [x(acentuar(juntar(base), semTags(sobre).trim()))];
      }
      if (n === "munder" && p1 && /^[_‾¯̲]$/.test(semTags(sob).trim())) return [x(acentuar(juntar(base), "\u0332"))];
      // v0.27e: base = chave com o termo, e p1 = rótulo dela → «(termo) [rótulo]».
      // v0.27f: o MathJax costuma pôr a chave dentro de um <mrow> de um filho só (classe OP do TeX).
      let bc = b;
      while (bc && nomeDe(bc) === "mrow" && filhosEl(bc).length === 1) bc = filhosEl(bc)[0];
      if (bc && /^(munder|mover)$/.test(nomeDe(bc))) {
        const [tb, ch] = filhosEl(bc);
        if (ch && /^[⏞⏟︷︸]$/.test(ch.textContent.trim())) {
          const rot = n === "munderover" ? [sob, sobre].filter((z) => semTags(z).trim()).join(" ") : (sob || sobre);
          return [x(comRotulo(tb ? juntar(mm(tb)) : "", rot))];
        }
      }
      // v0.27d: a chave horizontal (⏞ ⏟ ︷ ︸) não tem como ser desenhada: sai, fica o termo.
      if (/^[⏞⏟︷︸]$/.test(semTags(n === "mover" ? sobre : sob).trim())) return base;
      if (OPERADORES_GRANDES.test(bt) || el.getAttribute("movablelimits") === "true" || n !== "mover") {
        return [...anexar(anexar(base, "sub", sob), "sup", sobre), { tipo: "esp" }];
      }
      return anexar(base, "sup", sobre);
    }
    case "mtable": {
      const linhas = filhosEl(el).map((tr) => filhosEl(tr).filter((td) => nomeDe(td) === "mtd").map((td) => juntar(mmLinha(td))).filter(Boolean).join(" "));
      return [x(linhas.filter(Boolean).join("; "))];
    }
    case "mfenced": {
      const abre = el.getAttribute("open") ?? "(";
      const fecha = el.getAttribute("close") ?? ")";
      const sep = (el.getAttribute("separators") ?? ",").trim() || ",";
      const partes = filhosEl(el).map((c) => juntar(mm(c)));
      return [x(escH(abre) + partes.join(escH(sep[0]) + " ") + escH(fecha))];
    }
    case "mmultiscripts": {
      const fs = filhosEl(el); const base = fs[0] ? mm(fs[0]) : [];
      for (let i = 1; i + 1 < fs.length; i += 2) { if (nomeDe(fs[i]) === "mprescripts") break; anexar(base, "sub", jc(mm(fs[i]))); anexar(base, "sup", jc(mm(fs[i + 1]))); }
      return base;
    }
    default: {
      // mrow, mstyle, mpadded, menclose, math…: a linha dos filhos. Coeficiente binomial do KaTeX
      // (\binom: «(» + fração sem traço + «)») vira C(n, p).
      const fs = filhosEl(el);
      if (fs.length === 3 && nomeDe(fs[0]) === "mo" && fs[0].textContent.trim() === "(" && nomeDe(fs[1]) === "mfrac" && /^0/.test((fs[1].getAttribute("linethickness") || "").trim()) && fs[2].textContent.trim() === ")") {
        return [x(`C(${juntar(mm(fs[1]))})`)];
      }
      return fs.flatMap(mm);
    }
  }
}
export function mathmlParaHTML(math) { return juntar(mm(math)); }

// ---------- OMML (equações do Word) ----------
const om = (el) => {
  const n = (el.localName || "").toLowerCase();
  if (/^(m|w):.*pr$/.test(n) || n === "w:rpr" || n === "m:ctrlpr") return [];
  const f = (nome) => filhoOm(el, nome);
  const linha = (e) => (e ? omLinha(e) : []);
  const h = (e) => juntar(linha(e));
  const hc = (e) => jc(linha(e));
  const val = (pr, nome) => { const p = pr && filhoOm(pr, nome); return p ? p.getAttribute("m:val") ?? p.getAttribute("val") : null; };
  switch (n) {
    case "m:r": case "m:t": {
      const nor = [...el.getElementsByTagName("*")].some((c) => c.localName.toLowerCase() === "m:nor");
      return tokensDeTexto(textoOm(el), { texto: nor });
    }
    case "m:ssup": return anexar(linha(f("m:e")), "sup", hc(f("m:sup")));
    case "m:ssub": return anexar(linha(f("m:e")), "sub", hc(f("m:sub")));
    case "m:ssubsup": return anexar(anexar(linha(f("m:e")), "sub", hc(f("m:sub"))), "sup", hc(f("m:sup")));
    case "m:spre": return [x(`<sub>${hc(f("m:sub"))}</sub><sup>${hc(f("m:sup"))}</sup>`), ...linha(f("m:e"))];
    case "m:f": {
      const tipo = val(f("m:fpr"), "m:type");
      if (tipo === "noBar") return [x(`${h(f("m:num"))}, ${h(f("m:den"))}`)];
      return [x(`${par(h(f("m:num")))}/${par(h(f("m:den")))}`)];
    }
    case "m:rad": {
      const esconde = /^(on|1|true)$/.test(val(f("m:radpr"), "m:deghide") || "");
      return [x(raiz(esconde ? "" : h(f("m:deg")), h(f("m:e"))))];
    }
    case "m:nary": {
      const pr = f("m:narypr");
      const op = [x(escH(val(pr, "m:chr") || "∫"))];
      if (!/^(on|1|true)$/.test(val(pr, "m:subhide") || "")) anexar(op, "sub", hc(f("m:sub")));
      if (!/^(on|1|true)$/.test(val(pr, "m:suphide") || "")) anexar(op, "sup", hc(f("m:sup")));
      return [...op, { tipo: "esp" }, ...linha(f("m:e"))];
    }
    case "m:d": {
      const pr = f("m:dpr");
      const abre = val(pr, "m:begchr") ?? "(";
      const fecha = val(pr, "m:endchr") ?? ")";
      const sep = val(pr, "m:sepchr") ?? "|";
      const es = filhosOm(el, "m:e").map((e) => linha(e));
      const out = abre ? [{ tipo: ABRE.has(abre) ? "abre" : "x", h: escH(abre) }] : [];
      es.forEach((t, i) => { if (i) out.push(sep === "," || sep === ";" ? { tipo: "op", txt: sep, h: escH(sep) } : x(escH(sep))); out.push(...t); });
      if (fecha) out.push({ tipo: FECHA.has(fecha) ? "fecha" : "x", h: escH(fecha) });
      return out;
    }
    case "m:func": {
      const corpo = linha(f("m:e"));
      const abreLogo = corpo[0] && corpo[0].tipo === "abre";
      return [x(h(f("m:fname"))), ...(abreLogo ? [] : [{ tipo: "esp" }]), ...corpo];
    }
    case "m:acc": {
      // Chave como acento (o conversor do Office faz assim com \overbrace): fica o termo.
      const c = val(f("m:accpr"), "m:chr") || "\u0302";
      if (CHAVE_H.test(c)) return linha(f("m:e"));
      return [x(acentuar(h(f("m:e")), c))];
    }
    case "m:bar": return [x(acentuar(h(f("m:e")), (val(f("m:barpr"), "m:pos") || "bot") === "top" ? "\u0305" : "\u0332"))];
    case "m:limlow": case "m:limupp": {
      // v0.27e/f: a chave horizontal tem rótulo do termo INTEIRO → «(termo) [rótulo]», nunca índice
      // do último símbolo. O Word escreve a chave como m:groupChr; o conversor de MathML do Office
      // (MML2OMML.XSL) como m:acc com ⏞ ou como outro limLow/limUpp cujo limite é só a chave.
      const e = f("m:e");
      if (soChave(f("m:lim"))) return linha(e); // a própria chave, sem rótulo: fica o termo
      const filhosE = e ? [...e.children].filter((c) => !/^m:(ctrlpr|argpr)$/i.test(c.localName)) : [];
      const termo = filhosE.length === 1 ? termoDaChave(filhosE[0]) : null;
      if (termo) return [x(comRotulo(h(termo), hc(f("m:lim"))))];
      return anexar(linha(e), n === "m:limlow" ? "sub" : "sup", hc(f("m:lim")));
    }
    case "m:eqarr": return [x(filhosOm(el, "m:e").map((e) => h(e)).join("; "))];
    case "m:m": return [x(filhosOm(el, "m:mr").map((r) => filhosOm(r, "m:e").map((e) => h(e)).join(" ")).join("; "))];
    case "m:omathpara": return [x(filhosOm(el, "m:omath").map((e) => juntar(om(e))).join("; "))];
    default: return omLinha(el);
  }
};
// Filhos «de verdade» de um nó OMML: o Word embrulha os runs em <i>/<span> com estilo.
function filhosOm(el, nome) {
  const out = [];
  for (const c of el.children) {
    const n = c.localName.toLowerCase();
    if (n === nome) out.push(c);
    else if (!/^m:/.test(n) && !nome.endsWith("pr")) out.push(...filhosOm(c, nome));
  }
  return out;
}
const filhoOm = (el, nome) => filhosOm(el, nome)[0] || null;
function omLinha(el) {
  const out = [];
  for (const c of el.childNodes) {
    if (c.nodeType === 3) { if (c.nodeValue.trim()) out.push(...tokensDeTexto(c.nodeValue)); continue; }
    if (c.nodeType === 1) out.push(...om(c));
  }
  return out;
}
function textoOm(el) {
  let s = "";
  for (const c of el.childNodes) {
    if (c.nodeType === 3) s += c.nodeValue;
    else if (c.nodeType === 1 && !/pr$/.test(c.localName.toLowerCase())) s += textoOm(c);
  }
  return s.replace(/[\r\n\t]+/g, "");
}
// OMML vem como TEXTO dentro do comentário condicional; tags com «/>» são fechadas à mão porque o
// HTML não fecha elemento desconhecido sozinho (o <m:chr …/> engoliria os irmãos).
export function ommlParaHTML(fonte, criarTemplate) {
  const tpl = criarTemplate();
  tpl.innerHTML = String(fonte || "").replace(/<((?:m|w):[\w]+)([^<>]*?)\/>/gi, "<$1$2></$1>");
  const raiz = tpl.content;
  const tops = [...raiz.children];
  return tops.map((e) => juntar(om(e))).filter(Boolean).join(" ");
}

// ---------- LaTeX em texto (o «Copiar» do ChatGPT/Gemini dá Markdown com $…$ e \[…\]) ----------
const SIMB = {
  cdot: "·", times: "×", div: "÷", pm: "±", mp: "∓", leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠", approx: "≈", equiv: "≡", sim: "∼", cong: "≅",
  infty: "∞", pi: "π", Pi: "Π", alpha: "α", beta: "β", gamma: "γ", Gamma: "Γ", delta: "δ", Delta: "Δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", Theta: "Θ",
  iota: "ι", kappa: "κ", lambda: "λ", Lambda: "Λ", mu: "μ", nu: "ν", xi: "ξ", Xi: "Ξ", rho: "ρ", sigma: "σ", Sigma: "Σ", tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ", Phi: "Φ",
  chi: "χ", psi: "ψ", Psi: "Ψ", omega: "ω", Omega: "Ω",
  sum: "∑", prod: "∏", int: "∫", iint: "∬", oint: "∮", partial: "∂", nabla: "∇",
  to: "→", rightarrow: "→", leftarrow: "←", gets: "←", leftrightarrow: "↔", Rightarrow: "⇒", implies: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔", iff: "⇔", mapsto: "↦",
  in: "∈", notin: "∉", ni: "∋", subset: "⊂", supset: "⊃", subseteq: "⊆", supseteq: "⊇", cup: "∪", cap: "∩", emptyset: "∅", varnothing: "∅", setminus: "∖",
  forall: "∀", exists: "∃", nexists: "∄", neg: "¬", lnot: "¬", wedge: "∧", land: "∧", vee: "∨", lor: "∨", oplus: "⊕", veebar: "⊻", therefore: "∴", because: "∵",
  cdots: "⋯", ldots: "…", dots: "…", vdots: "⋮", ddots: "⋱", degree: "°", circ: "∘", ast: "∗", star: "⋆", bullet: "•", prime: "′", angle: "∠", perp: "⊥", parallel: "∥",
  mid: "|", vert: "|", lvert: "|", rvert: "|", Vert: "‖", langle: "⟨", rangle: "⟩", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉", lbrace: "{", rbrace: "}",
  ll: "≪", gg: "≫", propto: "∝", aleph: "ℵ", hbar: "ℏ", ell: "ℓ", Re: "ℜ", Im: "ℑ", N: "ℕ", Z: "ℤ", Q: "ℚ", R: "ℝ", C: "ℂ",
};
const FUNCOES = new Set(["sin", "cos", "tan", "cot", "sec", "csc", "sen", "tg", "cotg", "log", "ln", "lg", "exp", "lim", "max", "min", "sup", "inf", "det", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "mod", "gcd", "mdc", "mmc"]);
const IGNORAR = new Set(["displaystyle", "textstyle", "scriptstyle", "limits", "nolimits", "left", "right", "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr", "middle", "nonumber", "notag", "label"]);
const TEXTO = new Set(["text", "textrm", "textit", "textbf", "textnormal", "mbox", "mathrm", "mathit", "mathbf", "mathsf", "mathtt", "operatorname", "textsf", "texttt", "boldsymbol", "bm", "mathbb", "mathcal"]);
const ACENTO_TEX = { bar: "\u0304", overline: "\u0305", vec: "\u20d7", hat: "\u0302", widehat: "\u0302", tilde: "\u0303", widetilde: "\u0303", dot: "\u0307", ddot: "\u0308", underline: "\u0332", overrightarrow: "\u20d7" };

export function latexParaHTML(fonte) {
  const src = String(fonte || "");
  let i = 0;
  const fim = () => i >= src.length;
  const pularEsp = () => { while (!fim() && /\s/.test(src[i])) i++; };
  function nomeCmd() { let n = ""; if (/[A-Za-z]/.test(src[i])) { while (!fim() && /[A-Za-z]/.test(src[i])) n += src[i++]; } else n = src[i++] || ""; return n; }
  function grupoBruto() { // {…} sem interpretar (para \text)
    pularEsp();
    if (src[i] !== "{") return src[i++] || "";
    let n = 0, s = "";
    for (; !fim(); i++) { const c = src[i]; if (c === "{" && src[i - 1] !== "\\") { if (n++) s += c; continue; } if (c === "}" && src[i - 1] !== "\\") { if (--n === 0) { i++; break; } } s += c; }
    return s;
  }
  function argumento() { // um grupo {…}, um comando ou um caractere
    pularEsp();
    if (src[i] === "{") { i++; const t = linha("}"); i++; return t; }
    if (src[i] === "\\") { i++; return comando(nomeCmd()); }
    const c = src[i++];
    return c == null ? [] : tokensDeTexto(c);
  }
  function opcional() { pularEsp(); if (src[i] !== "[") return null; i++; const t = linha("]"); i++; return t; }
  function ambiente(nome) {
    // v0.27d: a especificação de colunas de array/alignat ({cc}, {2}) não é conteúdo: antes vazava
    // («cc1 0», «2x = 1»).
    if (/^(array|subarray|alignat\*?|alignedat)$/.test(nome)) grupoBruto();
    const fimTag = `\\end{${nome}}`;
    const j = src.indexOf(fimTag, i);
    const corpo = src.slice(i, j < 0 ? src.length : j);
    i = j < 0 ? src.length : j + fimTag.length;
    // A linha inteira é convertida de uma vez («x &= 1» → «x = 1», não «x =1»); a coluna vira um
    // espaço de LaTeX («\ »), porque espaço comum some no modo matemático («1 & 0» virava «10»).
    const linhas = corpo.split(/\\\\/).map((l) => latexParaHTML(l.replace(/(^|[^\\])&/g, "$1\\ "))).filter(Boolean);
    const dentro = linhas.join("; ");
    const delim = { cases: ["{ ", ""], dcases: ["{ ", ""], rcases: ["", " }"], pmatrix: ["(", ")"], bmatrix: ["[", "]"], Bmatrix: ["{", "}"], vmatrix: ["|", "|"], Vmatrix: ["‖", "‖"] }[nome] || ["", ""];
    return [x(delim[0] + dentro + delim[1])];
  }
  function comando(nome) {
    if (nome === "frac" || nome === "dfrac" || nome === "tfrac" || nome === "cfrac") { const a = juntar(argumento()); const b = juntar(argumento()); return [x(`${par(a)}/${par(b)}`)]; }
    if (nome === "binom" || nome === "dbinom" || nome === "tbinom") { const a = juntar(argumento()); const b = juntar(argumento()); return [x(`C(${a}, ${b})`)]; }
    if (nome === "sqrt") { const o = opcional(); return [x(raiz(o ? juntar(o) : "", juntar(argumento())))]; }
    if (TEXTO.has(nome)) { const t = grupoBruto(); return nome.startsWith("text") || nome === "mbox" ? tokensDeTexto(t, { texto: true }) : nome === "operatorname" ? [x(escH(t)), { tipo: "esp" }] : [x(latexParaHTML(t))]; }
    if (ACENTO_TEX[nome]) return [x(acentuar(juntar(argumento()), ACENTO_TEX[nome]))];
    if (nome === "underbrace" || nome === "overbrace") {
      const corpo = juntar(argumento());
      pularEsp();
      if (src[i] === "_" || src[i] === "^") { i++; return [x(comRotulo(corpo, jc(argumento())))]; }
      return [x(corpo)];
    }
    // v0.27d: o que vai acima ou abaixo de um símbolo vira expoente ou índice (com aviso ao colar).
    if (nome === "overset" || nome === "stackrel" || nome === "underset") { const sobre = juntar(argumento()); const base = argumento(); return anexar(base, nome === "underset" ? "sub" : "sup", sobre); }
    // \substack{i<n \\ j<m}: as condições empilhadas ficam lado a lado, separadas por vírgula.
    if (nome === "substack") { const corpo = grupoBruto(); return [x(corpo.split(/\\\\/).map((l) => latexParaHTML(l)).filter(Boolean).join(", "))]; }
    if (nome === "begin") { const env = grupoBruto(); return ambiente(env); }
    if (nome === "end") { grupoBruto(); return []; }
    if (nome === "quad" || nome === "qquad" || nome === "," || nome === ";" || nome === ":" || nome === " " || nome === ">") return [{ tipo: "esp" }];
    if (nome === "!") return [];
    if (nome === "\\") return [{ tipo: "op", txt: ";", h: ";" }];
    if (nome === "%" || nome === "$" || nome === "&" || nome === "#" || nome === "_") return [x(escH(nome))];
    if (nome === "{" || nome === "lbrace") return [{ tipo: "abre", h: "{" }];
    if (nome === "}" || nome === "rbrace") return [{ tipo: "fecha", h: "}" }];
    if (IGNORAR.has(nome)) { if (/^(left|right|big|Big|bigg|Bigg|bigl|bigr|Bigl|Bigr|middle)$/.test(nome)) { pularEsp(); if (src[i] === ".") i++; } return []; }
    if (FUNCOES.has(nome)) return [x(nome), { tipo: "esp" }];
    if (SIMB[nome]) {
      const c = SIMB[nome];
      if (ESPACADO.has(c)) return [{ tipo: "op", txt: c, h: escH(c) }];
      if (ABRE.has(c)) return [{ tipo: "abre", h: escH(c) }];
      if (FECHA.has(c)) return [{ tipo: "fecha", h: escH(c) }];
      if (/^[∑∏∐∫∬∭∮]$/.test(c)) return [x(c), { tipo: "esp" }]; // ∑ⁿᵢ₌₁ xᵢ: o termo vem depois de um espaço
      return [x(escH(c))];
    }
    return [x(escH(nome))];
  }
  function linha(fecha) {
    const out = [];
    while (!fim() && src[i] !== fecha) {
      const c = src[i];
      if (c === "\\") { i++; out.push(...comando(nomeCmd())); continue; }
      if (c === "^" || c === "_") {
        i++;
        const t = argumento();
        let h = jc(t);
        if (c === "^" && /^(∘|\\circ)$/.test(semTags(h))) h = "°";
        if (h === "°") { const ult = [...out].reverse().find((k) => k.h); if (ult) ult.h += "°"; else out.push(x("°")); continue; }
        anexar(out, c === "^" ? "sup" : "sub", h);
        continue;
      }
      if (c === "{") { i++; out.push(...linha("}")); i++; continue; }
      if (c === "}") { i++; continue; }
      if (c === "~") { i++; out.push({ tipo: "esp" }); continue; }
      if (c === "'") { i++; const ult = [...out].reverse().find((k) => k.h); if (ult) ult.h += "′"; continue; }
      i++;
      if (/\s/.test(c)) continue; // no modo matemático do LaTeX, espaço não conta
      out.push(...tokensDeTexto(c));
    }
    return out;
  }
  return juntar(linha(null));
}

// Texto colado com fórmulas em LaTeX → HTML; null quando não há fórmula (o navegador cola sozinho).
// $…$ só conta como fórmula se tiver cara de LaTeX (\, ^, _, {, =): «R$ 10,00 e R$ 20,00» é dinheiro.
const RE_TEX = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<![\w$\\])\$(?![\s$])([^$\n]+?)(?<![\s\\])\$(?![\w$])/g;
export function temLatex(texto) {
  RE_TEX.lastIndex = 0;
  let m;
  while ((m = RE_TEX.exec(String(texto || "")))) {
    const corpo = m[1] ?? m[2] ?? m[3] ?? m[4];
    if (m[4] == null || /[\\^_{}=]/.test(corpo)) return true;
  }
  return false;
}
// Etapa 3: nó leve de fórmula desenhada (span em linha, div em destaque), com o fallback linear.
// O limite vale ANTES de interpretar: acima dele a fórmula fica em linha, como antes.
export const MAX_TEX = 2000;
export const texValido = (t) => typeof t === "string" && t.trim().length > 0 && t.length <= MAX_TEX;
export function noMatHTML(tex, bloco = false) {
  const t = String(tex).trim();
  return bloco ? `<div class="rt-math-block" data-tex="${escH(t)}">${latexParaHTML(t)}</div>` : `<span class="rt-math" data-tex="${escH(t)}">${latexParaHTML(t)}</span>`;
}
// Fórmulas do texto que ficariam em linha por serem longas demais (para o aviso ao colar).
export function formulasLongas(texto) {
  let n = 0;
  String(texto || "").replace(RE_TEX, (todo, a, b, c, d) => { const corpo = a ?? b ?? c ?? d; if ((d == null || /[\\^_{}=]/.test(corpo)) && corpo.trim().length > MAX_TEX) n++; return todo; });
  return n;
}
// O texto colado SEM as fórmulas que viraram nó desenhado: é sobre ele que o aviso de «ficou em
// linha» é calculado (o que foi desenhado não mudou de forma).
export function semFormulasDesenhadas(texto) {
  return String(texto || "").replace(RE_TEX, (todo, a, b, c, d) => { const corpo = a ?? b ?? c ?? d; if (d != null && !/[\\^_{}=]/.test(corpo)) return todo; return texValido(corpo.trim()) ? " " : todo; });
}
export function textoComFormulasParaHTML(texto, { desenhar = false } = {}) {
  const t = String(texto || "").replace(/\r\n?/g, "\n");
  const letras = /[\u{1D400}-\u{1D7FF}]/u.test(t);
  if (!temLatex(t) && !letras) return null;
  const conv = t.replace(RE_TEX, (todo, a, b, c, d) => {
    const corpo = a ?? b ?? c ?? d;
    if (d != null && !/[\\^_{}=]/.test(corpo)) return todo;
    const destaque = a != null || b != null;
    const h = desenhar && texValido(corpo.trim()) ? noMatHTML(corpo, destaque) : latexParaHTML(corpo);
    return destaque ? `\n\u0000${h}\u0000\n` : `\u0000${h}\u0000`;
  });
  // Fora das fórmulas, o texto é escapado; dentro, já é HTML. A pontuação logo depois de uma
  // fórmula em destaque fica com ela (não abre um parágrafo só com «.»).
  const partes = conv.replace(/\u0000\n\s*([.,;:])/g, "$1\u0000\n").split("\u0000");
  const html = partes.map((p, k) => (k % 2 ? p : escH(normalizarLetrasMat(p)))).join("");
  const linhas = html.split("\n").map((l) => l.trim()).filter(Boolean);
  // A fórmula em destaque já é um bloco (div): não vai dentro de <p>.
  const bloco = (l) => /^<div class="rt-math-block"[^>]*>[\s\S]*<\/div>$/.test(l);
  if (linhas.length <= 1) return linhas[0] || "";
  return linhas.map((l) => (bloco(l) ? l : `<p>${l || "<br>"}</p>`)).join("");
}

// v0.27c (auditoria do PR #138): o caderno escreve a fórmula EM LINHA. Expoente, índice, raiz,
// somatório, limite e símbolos ficam fiéis; fração em dois andares vira «a/b» e matriz, sistema
// (chave) ou equações alinhadas viram linhas separadas por «;». Esta função diz, ANTES de colar,
// quais dessas estruturas a fonte tem, para o editor avisar o aluno do que mudou de forma.
// (Binomial em MathML — mfrac com linethickness 0 — vira C(n, p) e não conta como fração.)
export function formulasEmLinha(fonte) {
  const s = String(fonte || "");
  const achou = new Set();
  // Fração: LaTeX, Word (OMML; o tipo «lin» já é a/b e fica fiel) e MathML com traço.
  if (/\\[dtc]?frac\s*\{/.test(s) || /<mfrac\b(?![^>]*linethickness\s*=\s*["']?0)/i.test(s)) achou.add("fração");
  for (const m of s.matchAll(/<m:f[\s>][\s\S]*?<\/m:f>/gi)) if (!/<m:type\s+m:val=["']?(lin|skw)/i.test(m[0])) achou.add(/<m:type\s+m:val=["']?noBar/i.test(m[0]) ? "empilhado" : "fração");
  // Ambientes LaTeX: qualquer um com linhas (\\) ou colunas (&) é achatado.
  for (const m of s.matchAll(/\\begin\{([A-Za-z]+\*?)\}([\s\S]*?)\\end\{\1\}/g)) {
    const [, env, corpo] = m;
    if (/^(p|b|B|v|V|small)?matrix$|^(array|subarray)$/.test(env)) achou.add("matriz");
    else if (/\\\\|(^|[^\\])&/.test(corpo)) achou.add("sistema ou equações alinhadas");
  }
  // Word: matriz, sistema (eqArr) e várias equações num parágrafo só (oMathPara).
  if (/<m:m[\s>]/i.test(s)) achou.add("matriz");
  if (/<m:eqArr[\s>]/i.test(s)) achou.add("sistema ou equações alinhadas");
  for (const m of s.matchAll(/<m:oMathPara[\s>][\s\S]*?<\/m:oMathPara>/gi)) if ((m[0].match(/<m:oMath[\s>]/gi) || []).length > 1) achou.add("sistema ou equações alinhadas");
  // MathML: tabela (KaTeX/MathJax usam para matriz, sistema e alinhadas; o TeX junto diz qual).
  if (/<mtable\b/i.test(s) && !achou.has("matriz") && !achou.has("sistema ou equações alinhadas")) achou.add("matriz");
  // Acima ou abaixo de um símbolo, e termos empilhados sem traço (fora do binomial entre parênteses).
  if (/\\(overset|underset|stackrel|substack)\b/.test(s)) achou.add("empilhado");
  if (/(?<!\(\s*<\/mo>\s*)<mfrac\b[^>]*linethickness\s*=\s*["']?0/i.test(s)) achou.add("empilhado");
  // Chave horizontal sobre ou sob o termo.
  if (/\\(overbrace|underbrace)\b|[⏞⏟︷︸]/.test(s)) achou.add("chave");
  return ["fração", "matriz", "sistema ou equações alinhadas", "empilhado", "chave"].filter((k) => achou.has(k));
}
export const AVISO_FORMATOS_MAT = "O caderno escreve a fórmula em linha: expoente, índice, raiz, somatório e símbolos ficam como no original.";
