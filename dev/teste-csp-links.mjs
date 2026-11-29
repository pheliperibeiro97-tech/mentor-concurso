// Teste da guarda de links (urlSegura, src/util.js) e do coletor da CSP (src/csp-relatorio.js).
// Uso: node dev/teste-csp-links.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const U = await import(pathToFileURL(resolve(aqui, "..", "src/util.js")).href);
const C = await import(pathToFileURL(resolve(aqui, "..", "src/csp-relatorio.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };

ok(U.urlSegura("https://www.stf.jus.br/x") === "https://www.stf.jus.br/x", "https passa");
ok(U.urlSegura("  http://a.b ") === "http://a.b", "http passa (sem espaços)");
ok(U.urlSegura("mailto:x@y.z") === "mailto:x@y.z", "mailto passa");
for (const ruim of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,<script>1</script>", "vbscript:x", "blob:http://a/b", "//evil.com", "", null]) {
  ok(U.urlSegura(ruim) === null, "barrado: " + ruim);
}

ok(C.origemDoBloqueio("https://mentor-concurso.pages.dev/v1/cofre/abc123?x=1") === "https://mentor-concurso.pages.dev", "origem sem o caminho (id do cofre)");
ok(C.origemDoBloqueio("inline") === "inline" && C.origemDoBloqueio("data:image/png;base64,xx") === "data", "inline e data");
C.registrarViolacaoCSP({ effectiveDirective: "connect-src", blockedURI: "https://x.com/a/b", sourceFile: "https://app/assets/main.js", lineNumber: 3, disposition: "report" });
C.registrarViolacaoCSP({ effectiveDirective: "connect-src", blockedURI: "https://x.com/c", sourceFile: "https://app/assets/main.js", lineNumber: 9, disposition: "report" });
const rel = C.lerRelatorioCSP();
ok(Object.keys(rel).length === 1 && rel["connect-src https://x.com"].n === 2 && rel["connect-src https://x.com"].onde === "https://app:9", "agrega por diretiva + origem: " + JSON.stringify(rel));
for (let i = 0; i < 50; i++) C.registrarViolacaoCSP({ effectiveDirective: "img-src", blockedURI: `https://h${i}.com/`, disposition: "report" });
ok(Object.keys(C.lerRelatorioCSP()).length === 40, "limite de 40 entradas");
C.limparRelatorioCSP();
ok(Object.keys(C.lerRelatorioCSP()).length === 0, "limpar");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: links só http/https/mailto; coletor da CSP agrega por origem, sem caminho");
