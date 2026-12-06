// Guardas de saída (saida.js): quem fecha a janela consulta antes de gravar e sair.
// Guarda que FALHA não pode liberar a saída calada (perderia a nota do leitor).
// Uso: node dev/teste-saida.mjs
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { registrarGuardaDeSaida, podeSairDoApp } = await import("../src/saida.js");
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };
const log = () => JSON.parse(mem.get("mentor_errlog_v1") || "[]");

ok((await podeSairDoApp()) === true, "sem guardas: sai");
const t1 = registrarGuardaDeSaida(async () => true);
const t2 = registrarGuardaDeSaida(async () => false);
ok((await podeSairDoApp()) === false, "uma guarda pede para ficar: fica");
t2();
ok((await podeSairDoApp()) === true, "guarda tirada não conta mais");

const t3 = registrarGuardaDeSaida(async () => { throw new Error("falha simulada da nota"); });
ok((await podeSairDoApp()) === false, "guarda com erro e sem aoFalhar: FICA (padrão seguro)");
let viu = null;
ok((await podeSairDoApp({ aoFalhar: async (e) => { viu = e.message; return false; } })) === false, "aoFalhar escolhe ficar: fica");
ok(viu === "falha simulada da nota", "aoFalhar recebe o erro da guarda");
ok((await podeSairDoApp({ aoFalhar: async () => true })) === true, "aoFalhar escolhe sair mesmo assim: sai");
ok((await podeSairDoApp({ aoFalhar: async () => "sim" })) === false, "só true explícito libera a saída");
ok((await podeSairDoApp({ aoFalhar: async () => { throw new Error("pergunta quebrou"); } })) === false, "a própria pergunta falhou: fica");
const reg = log().filter((x) => x.origem === "saida");
ok(reg.length === 5 && reg.every((x) => /falha simulada da nota/.test(x.msg)), `cada falha vai para o diagnóstico (${reg.length} registros)`);
t1(); t3();

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-saida: ok");
