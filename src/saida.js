// Guardas de saída: quem tem algo por guardar (o leitor com nota escrita) registra aqui uma
// função que pergunta ao aluno e devolve true (pode sair) ou false (ficar). O fechamento da
// janela no app de computador (main.js, onCloseRequested) consulta as guardas ANTES de gravar e
// encerrar: lá o `beforeunload` não serve, porque o app é encerrado por `sair_do_app`.
//
// GUARDA QUE FALHA não libera a saída em silêncio: com um rascunho aberto, fechar calado perderia
// a nota. A falha vai para o diagnóstico e quem fecha decide pelo `aoFalhar` (o app pergunta ao
// aluno: continuar no app ou sair mesmo assim). Sem `aoFalhar`, o padrão seguro é FICAR.
import { registrarErro } from "./erro-log.js";

const guardas = new Set();

export function registrarGuardaDeSaida(fn) {
  guardas.add(fn);
  return () => guardas.delete(fn);
}

export function registrarFalhaDeSaida(e, contexto = "Uma verificação antes de fechar falhou") {
  const msg = String((e && e.message) || e || "erro desconhecido");
  try { registrarErro("saida", `${contexto}: ${msg}`, e && e.stack); } catch (_) { /* sem armazenamento */ }
  return msg;
}

export async function podeSairDoApp({ aoFalhar } = {}) {
  for (const g of [...guardas]) {
    let ok;
    try {
      ok = await g();
    } catch (e) {
      registrarFalhaDeSaida(e);
      if (!aoFalhar) return false;
      try { return (await aoFalhar(e)) === true; } catch (_) { return false; }
    }
    if (!ok) return false;
  }
  return true;
}
