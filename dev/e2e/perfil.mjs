// Abre o navegador com um perfil temporário próprio, ISOLADO do Windows, e o APAGA: ao fechar o
// contexto e, se o teste quebrar no meio, na saída do processo. Sem isto cada execução deixava dezenas
// de MB em %TEMP% (em 09/12/2026 eram 7.075 perfis e o disco encheu) e, pior, o Edge conectava sozinho
// a conta do Windows e importava o histórico dele, com caminhos de arquivos pessoais.
// Todo teste ou script de captura abre o navegador por aqui.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { DatabaseSync } from "node:sqlite";

// O `ctx.route` dos testes só alcança as páginas. Isto corta a rede do PRÓPRIO navegador: tudo o que não
// é a máquina local vai para um proxy que não existe, e nenhum nome externo é resolvido.
const SEM_REDE = ["--proxy-server=http://127.0.0.1:9", "--proxy-bypass-list=localhost;127.0.0.1", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1", "--disable-sync"];
// `msImplicitSignin` é o login automático com a conta do Windows; as preferências de login não o impedem.
// Os demais são os que o Playwright 1.65 já desliga: repetir a opção SUBSTITUI a lista dele.
const DESLIGADOS = "--disable-features=" + ["msImplicitSignin", "AvoidUnnecessaryBeforeUnloadCheckSync", "DestroyProfileOnBrowserClose", "HttpsUpgrades", "HttpsFirstBalancedModeAutoEnable", "LensOverlay", "MediaRouter", "PaintHolding", "ThirdPartyStoragePartitioning", "AvoidCorsURLLoaderRestartOnRedirect", "TcpPortRandomizationWin", "OptimizationHints", "NetworkTimeServiceQuerying", "AimEnabled", "PreconnectToSearch", "msForceBrowserSignIn", "msEdgeUpdateLaunchServicesPreferredVersion"].join(",");

function semear(dir) {
  fs.mkdirSync(path.join(dir, "Default"));
  fs.writeFileSync(path.join(dir, "Default", "Preferences"), JSON.stringify({ signin: { allowed: false, allowed_on_next_startup: false } }));
  fs.writeFileSync(path.join(dir, "Local State"), JSON.stringify({ ie_react: { has_done_one_time_ie_import: true } })); // "já importou": não importa
}

// O que do Windows entrou no perfil (só contagens: nunca imprime conta nem caminho). Vazio = isolado.
export function conferirIsolamento(dir) {
  const achados = [];
  const pref = JSON.parse(fs.readFileSync(path.join(dir, "Default", "Preferences"), "utf8"));
  const local = JSON.parse(fs.readFileSync(path.join(dir, "Local State"), "utf8"));
  if ((pref.account_info || []).length || Object.values(local.profile?.info_cache || {}).some((p) => p.user_name || p.gaia_id)) achados.push("conta conectada");
  if (pref.google?.services?.consented_to_sync) achados.push("sincronização consentida");
  const db = new DatabaseSync(path.join(dir, "Default", "History"), { readOnly: true });
  try {
    const arquivos = db.prepare("select count(*) n from urls where url like 'file:%'").get().n;
    const importadas = db.prepare("select count(*) n from visit_source").get().n; // visita comum não entra nesta tabela
    if (arquivos) achados.push(`${arquivos} caminhos de arquivo no histórico`);
    if (importadas) achados.push(`${importadas} visitas importadas ou sincronizadas`);
  } finally { db.close(); }
  return achados;
}

// Vale mesmo que o teste ignore o erro do `close` ou chame `process.exit(0)`.
let vazou = false;
process.on("exit", () => { if (vazou) process.exitCode = 1; });

const semIndiceAuto = ({ indiceAuto, ...o }) => o;
export async function abrirPerfil(prefixo, opcoes = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefixo));
  // O Edge ainda solta arquivos por alguns instantes depois de fechar: daí as novas tentativas.
  const apagar = () => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); } catch (e) { console.error(`Perfil temporário não apagado: ${dir} (${e.code})`); } };
  const conferir = () => {
    let achados; try { achados = conferirIsolamento(dir); } catch (e) { achados = [`não deu para conferir (${e.code || e.name})`]; }
    if (achados.length) { vazou = true; console.error(`FALHA de isolamento do perfil ${prefixo}: ${achados.join("; ")}`); }
  };
  let ctx;
  try { semear(dir); ctx = await chromium.launchPersistentContext(dir, { ...semIndiceAuto(opcoes), args: [...(opcoes.args || []), ...SEM_REDE, DESLIGADOS] }); } catch (e) { apagar(); throw e; }
  // Onda 3c: o índice por significado automático fica desligado nos testes (faria pedidos de embedding no meio
  // das contagens); o teste dele liga com { indiceAuto: true }.
  if (!opcoes.indiceAuto) await ctx.addInitScript(() => { try { localStorage.setItem("mentor_indice_auto", "desligado"); } catch (_) {} });
  // Registrado DEPOIS de abrir: na saída, o Playwright encerra o navegador antes de apagarmos.
  process.once("exit", apagar);
  const fechar = ctx.close.bind(ctx);
  let fechado = false;
  ctx.close = async (...a) => { await fechar(...a); if (fechado) return; fechado = true; conferir(); apagar(); if (!fs.existsSync(dir)) process.off("exit", apagar); };
  return ctx;
}
