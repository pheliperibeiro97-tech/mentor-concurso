// Abre o navegador com um perfil temporário próprio e o APAGA: ao fechar o contexto e, se o teste
// quebrar no meio, na saída do processo. Sem isto cada execução deixava dezenas de MB em %TEMP%
// (em 09/12/2026 eram 7.075 perfis e o disco encheu). Todo teste novo abre o navegador por aqui.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";

export async function abrirPerfil(prefixo, opcoes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefixo));
  // O Edge ainda solta arquivos por alguns instantes depois de fechar: daí as novas tentativas.
  const apagar = () => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); } catch (e) { console.error(`Perfil temporário não apagado: ${dir} (${e.code})`); } };
  let ctx;
  try { ctx = await chromium.launchPersistentContext(dir, opcoes); } catch (e) { apagar(); throw e; }
  // Registrado DEPOIS de abrir: na saída, o Playwright encerra o navegador antes de apagarmos.
  process.once("exit", apagar);
  const fechar = ctx.close.bind(ctx);
  ctx.close = async (...a) => { await fechar(...a); apagar(); if (!fs.existsSync(dir)) process.off("exit", apagar); };
  return ctx;
}
