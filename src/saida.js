// Guardas de saída: quem tem algo por guardar (o leitor com nota escrita) registra aqui uma
// função que pergunta ao aluno e devolve true (pode sair) ou false (ficar). O fechamento da
// janela no app de computador (main.js, onCloseRequested) consulta as guardas ANTES de gravar e
// encerrar: lá o `beforeunload` não serve, porque o app é encerrado por `sair_do_app`.
const guardas = new Set();

export function registrarGuardaDeSaida(fn) {
  guardas.add(fn);
  return () => guardas.delete(fn);
}

export async function podeSairDoApp() {
  for (const g of [...guardas]) {
    try { if (!(await g())) return false; } catch (_) { /* guarda com erro não prende o aluno */ }
  }
  return true;
}
