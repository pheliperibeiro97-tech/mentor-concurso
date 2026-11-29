// Teste dos segredos no cofre do sistema (src/segredos.js) e da saída deles do estado gravado.
// Uso: node dev/teste-segredos.mjs
import { criarGuardaSegredos, configSemSegredos, MARCA } from "../src/segredos.js";
import { estadoParaGravar } from "../src/persistence.js";

const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };
const falso = () => {
  const cofre = new Map();
  const f = { cofre, falharGravar: false, falharLer: false, falharApagar: false };
  f.sistema = {
    ler: async (n) => { if (f.falharLer) throw new Error("ler"); return cofre.get(n) ?? null; },
    gravar: async (n, v) => { if (f.falharGravar) throw new Error("gravar"); cofre.set(n, v); },
    apagar: async (n) => { if (f.falharApagar) throw new Error("apagar"); cofre.delete(n); },
  };
  return f;
};
// Simula o ciclo do disco: grava (antesDeGravar + JSON) e lê de novo (JSON + aoCarregar).
const gravar = async (g, estado) => JSON.stringify(estadoParaGravar(estado, { segredosFora: await g.antesDeGravar(estado), blobs: true }));
const ler = async (g, json) => { const e = JSON.parse(json); await g.aoCarregar(e); return e; };

// 1. Migração: estado antigo com os segredos dentro → vão para o sistema e saem do JSON.
let f = falso();
let g = criarGuardaSegredos(f.sistema);
const estado = { config: { tema: "escuro", iaKey: "CHAVE-1", iaKeyReserva: "RESERVA-1", syncNuvem: { conectado: true, frase: "frase secreta" } }, perfis: [] };
let json = await gravar(g, estado);
ok(!json.includes("CHAVE-1") && !json.includes("RESERVA-1") && !json.includes("frase secreta"), "nenhum segredo no JSON gravado: " + json);
ok(f.cofre.get("config.iaKey") === "CHAVE-1" && f.cofre.get("config.syncNuvem.frase") === "frase secreta", "segredos no cofre do sistema");
ok(JSON.parse(json).config.syncNuvem.conectado === true && JSON.parse(json).config.tema === "escuro", "o resto do config continua");
ok(estado.config.iaKey === "CHAVE-1" && estado.config.syncNuvem.frase === "frase secreta", "o objeto vivo não perde os segredos");

// 2. Leitura num boot novo (outro guarda, como reabrir o app): voltam à memória.
g = criarGuardaSegredos(f.sistema);
let lido = await ler(g, json);
ok(lido.config.iaKey === "CHAVE-1" && lido.config.iaKeyReserva === "RESERVA-1" && lido.config.syncNuvem.frase === "frase secreta", "boot novo restaura os segredos");
ok(lido.config[MARCA] === undefined, "a marca não fica na memória");

// 3. Gravar falha → o segredo FICA no JSON (estado gordo, nunca perdido).
f = falso(); f.falharGravar = true;
g = criarGuardaSegredos(f.sistema);
json = await gravar(g, { config: { iaKey: "CHAVE-2" } });
ok(json.includes("CHAVE-2"), "se o cofre do sistema falha ao gravar, a chave continua no estado");

// 4. Usuário apaga a chave → some do sistema; e, mesmo se a remoção lá falhar, não volta.
f = falso(); g = criarGuardaSegredos(f.sistema);
const e4 = { config: { iaKey: "CHAVE-3" } };
await gravar(g, e4);
f.falharApagar = true;
e4.config.iaKey = "";
json = await gravar(g, e4);
g = criarGuardaSegredos(f.sistema);
lido = await ler(g, json);
ok(lido.config.iaKey === "", "chave apagada pelo usuário não ressuscita do cofre do sistema (remoção falhou)");
f.falharApagar = false;
const e4b = { config: { iaKey: "CHAVE-4" } };
g = criarGuardaSegredos(f.sistema);
await gravar(g, e4b); delete e4b.config.iaKey; await gravar(g, e4b);
ok(!f.cofre.has("config.iaKey"), "desconectar/apagar remove do cofre do sistema");

// 5. Leitura falha num boot → nesta sessão fica sem; a próxima gravação mantém a marca e o
//    boot seguinte restaura (não fica órfão).
f = falso(); g = criarGuardaSegredos(f.sistema);
json = await gravar(g, { config: { iaKey: "CHAVE-5" } });
f.falharLer = true;
g = criarGuardaSegredos(f.sistema);
lido = await ler(g, json);
ok(lido.config.iaKey === undefined, "leitura falhou: sem a chave nesta sessão");
json = await gravar(g, lido);
f.falharLer = false;
g = criarGuardaSegredos(f.sistema);
lido = await ler(g, json);
ok(lido.config.iaKey === "CHAVE-5", "boot seguinte recupera a chave (marca preservada)");

// 6. Trocar a chave grava a nova.
f = falso(); g = criarGuardaSegredos(f.sistema);
const e6 = { config: { iaKey: "A" } };
await gravar(g, e6); e6.config.iaKey = "B"; await gravar(g, e6);
ok(f.cofre.get("config.iaKey") === "B", "troca de chave chega ao sistema");

// 7. Sem guarda (web): nada sai.
ok(JSON.stringify(estadoParaGravar({ config: { iaKey: "WEB" } }, { blobs: true })).includes("WEB"), "web: segredos continuam no estado");
ok(configSemSegredos({ a: 1 }, new Set()).a === 1, "conjunto vazio não mexe");

erros.forEach((e) => console.log("XX  " + e));
console.log(erros.length ? `\n${erros.length} falha(s)` : "ok  segredos no cofre do sistema: migração, leitura, falhas e remoção");
process.exit(erros.length ? 1 : 0);
