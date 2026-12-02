// REFERÊNCIAS CITADAS (v0.24) — seção própria da Lei Seca e da Jurisprudência para as indicações
// com `citada` (extraídas de um material e confirmadas pelo usuário). Elas NÃO têm o texto da
// norma/julgado: não entram na lista de leitura, nas contagens de artigos/lidos, no estudo nem na
// revisão (ver os filtros `!i.citada`). Aqui aparecem separadas, com a proveniência (material,
// localização e trecho) e as ações: abrir o material, importar o texto oficial (pelos fluxos de
// importação de sempre, que têm a sua própria revisão) e remover a referência.
//
// Contexto: indicações são da CONTA (valem para todos os concursos), materiais são do concurso.
// Uma referência só aparece no concurso ativo se alguma das suas origens é material DESTE
// concurso; as outras são só contadas («N citadas em materiais de outros concursos»).
import { esc } from "../../util.js";
import { icone } from "../../icones.js";
import { acharExistente, extrairCitacoes, tipoIndicacao } from "../../citacoes.js";

const ROT_ESTADO = { explicita: "citação explícita", incompleta: "citação incompleta", inferida: "inferida pela IA", "nao-localizada": "não localizada no texto" };

export function citadasDoContexto(st, tipo) {
  const docs = new Set((st.documentos || []).map((d) => d.id));
  const todas = (st.indicacoes || []).filter((i) => i.citada && tipoIndicacao(i) === tipo);
  const aqui = todas.filter((i) => (i.citada.origens || []).some((o) => o.docId && docs.has(o.docId)));
  return { aqui, outras: todas.length - aqui.length };
}

// Texto já importado depois? (o item com texto, se houver; o registro importado nunca é alterado)
function importadoDe(st, i) {
  if (i.citada.ligadaA) { const x = (st.indicacoes || []).find((y) => y.id === i.citada.ligadaA && (y.texto || "").trim()); if (x) return x; }
  const [c] = extrairCitacoes([{ local: "", texto: i.referencia || "" }]);
  if (!c) return null;
  const ex = acharExistente(c, (st.indicacoes || []).filter((y) => !y.citada && (y.texto || "").trim()));
  return ex ? ex.ind : null;
}

export function referenciasCitadasHTML(st, tipo, aberta) {
  const { aqui, outras } = citadasDoContexto(st, tipo);
  if (!aqui.length && !outras) return "";
  const nome = tipo === "lei" ? "norma" : "decisão";
  const linha = (i) => {
    const imp = importadoDe(st, i);
    const origens = i.citada.origens || [];
    return `<li class="cit-item">
      <div class="cit-cab"><b class="cit-ref">${esc(i.referencia)}</b>
        <span class="cit-tag cit-${esc(i.citada.estado)}">${esc(ROT_ESTADO[i.citada.estado] || i.citada.estado)}</span>
        ${imp ? `<span class="cit-tag cit-ok">${icone("check")} texto já importado</span>` : `<span class="cit-tag cit-pend">texto da ${nome} ainda não importado</span>`}
      </div>
      <ul class="cit-origens">${origens.map((o) => `<li><button type="button" class="lnk cit-abrir" data-action="cit-material" data-doc="${esc(o.docId || "")}" data-tip="Abrir o material">${icone("file-text")} ${esc(o.docTitulo || "material")}${o.local ? `, ${esc(o.local)}` : ""}</button>${o.vezes > 1 ? ` <span class="muted small">(${o.vezes} vezes)</span>` : ""}<blockquote class="cit-trecho">${esc(o.trecho || "")}</blockquote></li>`).join("")}</ul>
      <div class="cit-acoes">
        ${imp ? `<button type="button" class="btn btn-ghost btn-sm" data-action="cit-abrir-importado" data-id="${esc(imp.id)}">Abrir o texto importado</button>` : `<button type="button" class="btn btn-soft btn-sm" data-action="cit-importar" data-id="${esc(i.id)}" data-tip="Abre a importação de sempre (com revisão antes de adicionar). Nada é gravado sem você confirmar.">Importar o texto oficial</button>`}
        <button type="button" class="btn btn-ghost btn-sm" data-action="cit-remover" data-id="${esc(i.id)}">Remover referência</button>
      </div>
    </li>`;
  };
  return `<details class="cit-sec" data-cit-sec${aberta ? " open" : ""}>
    <summary>${icone("quote")} <b>Referências citadas nos seus materiais</b> <span class="cnt">${aqui.length}</span><span class="muted small">· sem o texto da ${nome}; não contam como ${tipo === "lei" ? "artigos" : "julgados"} nem como lidos</span><span class="cit-chev" aria-hidden="true">${icone("chevron-down")}</span></summary>
    ${aqui.length ? `<ul class="cit-lista">${aqui.map(linha).join("")}</ul>` : ""}
    ${outras ? `<p class="muted small cit-outras">${outras} ${outras === 1 ? "referência citada" : "referências citadas"} em materiais de outros concursos (aparecem lá).</p>` : ""}
  </details>`;
}
