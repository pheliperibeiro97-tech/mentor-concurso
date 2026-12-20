// SEGREDOS NO COFRE DO SISTEMA (Onda 4, 29/11/2026).
//
// No desktop, a chave da IA (e a reserva) e a senha do cofre na nuvem ficavam em texto puro no
// banco SQLite, dentro do estado. Quem copiasse o arquivo levava junto a chave paga do Gemini e
// a identidade do cofre. Agora elas moram no Gerenciador de Credenciais do Windows (protegido
// pela conta do usuário) e o estado gravado não as leva.
//
// Regras de segurança, as mesmas das figuras no blob:
//   - um segredo só sai do JSON depois de CONFIRMADA a gravação no cofre do sistema; se a
//     gravação falhar, ele continua no estado (gordo, mas nunca perdido);
//   - o estado guarda QUAIS saíram (`config.segredosNoSistema`). Na leitura, só esses são
//     restaurados: uma chave que o usuário apagou nunca "ressuscita" do cofre do sistema,
//     mesmo que a remoção lá tenha falhado;
//   - estado antigo (com o segredo dentro) continua valendo; a 1ª gravação faz a migração.
//
// Na web não há cofre do sistema: os segredos continuam no IndexedDB, sob a CSP. A limitação
// está documentada (a CSP reduz o risco de um script alheio lê-los; não o elimina).

// `syncNuvem.cofreId` (Onda 4): o endereço aleatório do cofre. Quem o tem lê o envelope cifrado e
// pode apagar conteúdo, então é tratado como segredo também.
export const SEGREDOS = [["iaKey"], ["iaKeyReserva"], ["iaKeyTerceira"], ["syncNuvem", "frase"], ["syncNuvem", "cofreId"]];
export const MARCA = "segredosNoSistema";

const nomeDe = (cam) => "config." + cam.join(".");
const lerCam = (cfg, cam) => cam.reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), cfg);
function escreverCam(cfg, cam, v) {
  let o = cfg;
  for (const k of cam.slice(0, -1)) {
    if (!o[k] || typeof o[k] !== "object") o[k] = {};
    o = o[k];
  }
  o[cam[cam.length - 1]] = v;
}

// `sistema`: { ler(nome) → string|null, gravar(nome, valor), apagar(nome) }, todos assíncronos.
export function criarGuardaSegredos(sistema) {
  const confirmados = new Map(); // nome -> valor que o cofre do sistema tem (conferido)
  // Listados na marca, mas a leitura falhou neste boot: continuam na marca, para a próxima
  // leitura tentar de novo (senão a gravação seguinte os tiraria dela e ficariam órfãos).
  const naoLidos = new Set();

  return {
    // Depois de ler o estado do disco: devolve à memória os segredos que foram para o sistema.
    async aoCarregar(estado) {
      const cfg = estado && estado.config;
      if (!cfg) return;
      const fora = new Set(Array.isArray(cfg[MARCA]) ? cfg[MARCA] : []);
      for (const cam of SEGREDOS) {
        const nome = nomeDe(cam);
        if (!fora.has(nome) || lerCam(cfg, cam) !== undefined) continue;
        try {
          const v = await sistema.ler(nome);
          if (typeof v === "string" && v) {
            escreverCam(cfg, cam, v);
            confirmados.set(nome, v);
          }
        } catch (_) {
          // Sem o segredo agora: a IA/o cofre ficam sem ele nesta sessão. Não apaga nada.
          naoLidos.add(nome);
        }
      }
      delete cfg[MARCA]; // é marca de disco, não estado de memória
    },

    // Antes de gravar: leva ao sistema o que mudou e diz quais segredos podem sair do JSON.
    async antesDeGravar(estado) {
      const cfg = (estado && estado.config) || {};
      const fora = new Set();
      for (const cam of SEGREDOS) {
        const nome = nomeDe(cam);
        const v = lerCam(cfg, cam);
        if (v === undefined && naoLidos.has(nome)) {
          fora.add(nome); // continua no sistema; a próxima leitura tenta de novo
          continue;
        }
        if (typeof v === "string" && v) {
          naoLidos.delete(nome);
          if (confirmados.get(nome) !== v) {
            try {
              await sistema.gravar(nome, v);
              confirmados.set(nome, v);
            } catch (_) {
              continue; // fica no estado
            }
          }
          fora.add(nome);
        } else if (confirmados.has(nome) || naoLidos.has(nome)) {
          naoLidos.delete(nome);
          // O usuário apagou (ou desconectou): some do sistema também. Se falhar, a marca não o
          // lista mais, então ele não volta na próxima leitura.
          try { await sistema.apagar(nome); } catch (_) {}
          confirmados.delete(nome);
        }
      }
      return fora;
    },
  };
}

// Cópia do `config` sem os segredos que já estão no sistema, com a marca de quais saíram.
// Não toca no objeto vivo.
export function configSemSegredos(config, fora) {
  if (!config || !fora || !fora.size) return config;
  const out = { ...config };
  if (out.syncNuvem && typeof out.syncNuvem === "object") out.syncNuvem = { ...out.syncNuvem };
  for (const cam of SEGREDOS) {
    if (!fora.has(nomeDe(cam))) continue;
    let o = out;
    for (const k of cam.slice(0, -1)) o = o && o[k];
    if (o && typeof o === "object") delete o[cam[cam.length - 1]];
  }
  out[MARCA] = [...fora];
  return out;
}
