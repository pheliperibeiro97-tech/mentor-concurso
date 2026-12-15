// Etapa 5 (§12.6, T3) — CONFERIDOR DE ORIGEM de um resumo pela IA. Só para teste; HEURÍSTICO.
// Separa a camada do material dos blocos de complemento (blockquote.rt-complemento) e aponta:
//  (a) termo jurídico ausente da fonte NA CAMADA DO MATERIAL (regra nova apresentada como do material);
//      o mesmo termo dentro de um complemento não é achado, só é contado;
//  (b) afirmação de frequência em qualquer camada;
//  (c) artigo citado na camada do material que a fonte não tem;
//  (d) complemento sem rótulo, ou linha com rótulo de complemento solta na camada do material;
//  (e) complemento que afirma ausência no material («o material não trata/detalha/menciona…») — frente 61, R2;
//  (f) artigo que a fonte tem, citado num complemento e ausente da camada do material — frente 61, R3.
// Procura palavras: não comprova fidelidade. Uma regra errada escrita com palavras comuns passa.
export const TERMOS_JURIDICOS = ["ordem pública", "nulidade", "natureza jurídica", "doutrina", "majoritári", "STF", "STJ", "súmula", "jurisprudência", "Enunciado"];
export const FREQUENCIA = ["bancas adoram", "bancas costumam", "cai muito", "mais cobrad", "sempre cobram"];
export const AUSENCIA = /(material|conte[uú]do|texto|trecho|fonte)[^.]{0,25}n[aã]o (detalha|trata|aborda|menciona|traz|disp[oõ]e|cuida|fala|apresenta|regula|especifica|explica|aprofunda|define|esclarece|prev[eê])/i;
const ROTULO = /^(Por quê|Exemplo|Contexto|Mnemônico)\s*:/i; // D-5m: «Para entender», «Para lembrar» e «Atenção» em <aside> viram achado (d)

const sem = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const texto = (h) => String(h || "").replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|\/blockquote)\b[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ");
const linhas = (h) => texto(h).split("\n").map((x) => x.trim()).filter(Boolean);
const arts = (s) => new Set([...String(s || "").matchAll(/\bart(?:igo)?s?\.?\s*(\d+)/gi)].map((m) => m[1]));
const artsDaFonte = (s) => { const r = arts(s); for (const m of String(s || "").matchAll(/\barts?\.?\s*(\d+)\s*(?:a|até)\s*(\d+)/gi)) for (let n = +m[1]; n <= +m[2] && n - m[1] < 200; n++) r.add(String(n)); return r; };

export function conferirOrigem(html, fonte) {
  const complementos = [];
  const material = String(html || "").replace(/<blockquote class="rt-complemento">([\s\S]*?)<\/blockquote>/g, (_, d) => { complementos.push(d); return " "; });
  const f = sem(fonte), achados = [];
  const tMat = sem(texto(material));
  for (const t of TERMOS_JURIDICOS) if (tMat.includes(sem(t)) && !f.includes(sem(t))) achados.push({ tipo: "a", termo: t });
  const tudo = sem(texto(html));
  for (const t of FREQUENCIA) if (tudo.includes(sem(t))) achados.push({ tipo: "b", termo: t });
  const fa = artsDaFonte(fonte);
  for (const a of arts(texto(material))) if (!fa.has(a)) achados.push({ tipo: "c", termo: "art. " + a });
  for (const c of complementos) { const l = linhas(c)[0] || ""; if (!ROTULO.test(l)) achados.push({ tipo: "d", termo: "complemento sem rótulo: " + l.slice(0, 40) }); }
  for (const l of linhas(material)) if (ROTULO.test(l)) achados.push({ tipo: "d", termo: "rótulo fora do complemento: " + l.slice(0, 40) });
  for (const c of complementos) { const t = texto(c).replace(/\s+/g, " ").trim(); const m = t.match(AUSENCIA); if (m) achados.push({ tipo: "e", termo: (m[0].match(/(?:material|conte[uú]do|texto|trecho|fonte)(?![\s\S]*(?:material|conte[uú]do|texto|trecho|fonte))[\s\S]*$/i) || [m[0]])[0] }); }
  const am = arts(texto(material));
  for (const a of arts(texto(complementos.join(" ")))) if (fa.has(a) && !am.has(a)) achados.push({ tipo: "f", termo: "art. " + a });
  const tCompl = sem(texto(complementos.join(" ")));
  return {
    achados,
    complementos: complementos.length,
    rotulos: complementos.map((c) => ((linhas(c)[0] || "").match(ROTULO) || [])[1] || null),
    termosEmComplemento: TERMOS_JURIDICOS.filter((t) => tCompl.includes(sem(t)) && !f.includes(sem(t))),
  };
}
