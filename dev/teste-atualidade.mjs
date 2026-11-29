// Teste da atualidade dos entendimentos (src/atualidade.js).
// Uso: node dev/teste-atualidade.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const A = await import(pathToFileURL(resolve(aqui, "..", "src/atualidade.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };
const agora = new Date("2026-11-29T12:00:00Z");
ok(A.lerData("12/03/2024").toISOString().slice(0, 10) === "2024-03-12" && A.lerData("2024-03-12T10:00:00Z").toISOString().slice(0, 10) === "2024-03-12" && A.lerData("ontem") === null, "lê dd/mm/aaaa e ISO");
ok(A.situacaoEntendimento({ dataJulgamento: "10/10/2026" }, agora).estado === "vigente", "julgado recente: vigente");
const velho = A.situacaoEntendimento({ dataJulgamento: "10/10/2023", status: "vigente" }, agora);
ok(velho.estado === "nao-confirmado" && /há mais de 12 meses/.test(velho.texto), "julgado de 2023 marcado 'vigente': aparece não confirmado: " + velho.texto);
ok(A.situacaoEntendimento({ dataJulgamento: "10/10/2023", verificadoEm: "2026-11-01" }, agora).estado === "vigente", "verificado há pouco: vale de novo");
ok(A.situacaoEntendimento({ verificadoEm: "2025-01-01", dataDivulgacao: "2026-10-01" }, agora).estado === "nao-confirmado", "a verificação manda: verificada há mais de 12 meses, mesmo com divulgação recente");
ok(A.situacaoEntendimento({ status: "superado", dataJulgamento: "10/10/2026" }, agora).estado === "superado", "superado continua superado");
ok(A.situacaoEntendimento({}, agora).estado === "nao-confirmado", "sem data nenhuma: não confirmado");
if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: atualidade dos entendimentos (não confirmado após 12 meses sem verificação; confirmar renova)");
