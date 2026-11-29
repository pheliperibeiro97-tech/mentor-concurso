// Teste das recomendações com eficácia como indício (src/recomendacoes.js).
// Uso: node dev/teste-recomendacoes.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const R = await import(pathToFileURL(resolve(aqui, "..", "src/recomendacoes.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };
const em = "2026-11-10T12:00:00.000Z";
const t = (topicoId, data, acertou) => ({ topicoId, data, acertou });
const serie = (top, data, n, acertos) => Array.from({ length: n }, (_, i) => t(top, data, i < acertos));
const antes = "2026-11-01T10:00:00.000Z", depois = "2026-11-20T10:00:00.000Z";
const rec = R.novaRecomendacao({ titulo: "Revisar recursos", topicoId: "A", decisao: "seguida" }, new Date(em));

// 1. Amostra pequena: não conclui.
let e = R.eficacia(rec, [...serie("A", antes, 10, 4), ...serie("A", depois, 5, 5)]);
ok(e.estado === "amostra-pequena" && /menos de 10/.test(e.texto), "5 questões depois: não conclui: " + e.texto);

// 2. Melhora maior que a dos tópicos parecidos: indício de melhora, com números.
const ts = [
  ...serie("A", antes, 10, 4), ...serie("A", depois, 10, 8), // 40% → 80%
  ...serie("B", antes, 10, 4), ...serie("B", depois, 10, 5), // parecido: 40% → 50%
  ...serie("C", antes, 10, 9), ...serie("C", depois, 10, 9), // NÃO parecido (90%): fora da comparação
];
e = R.eficacia(rec, ts);
ok(e.estado === "indicio-melhora", "40→80 contra 40→50: indício de melhora: " + e.estado);
ok(e.numeros.comparacao.topicos === 1 && /não é prova/.test(e.texto) && /40% em 10 questões antes, 80% em 10 depois/.test(e.texto), "texto com números e ressalva: " + e.texto);

// 3. Se os parecidos melhoraram igual, não atribui ao Mentor.
const ts2 = [...serie("A", antes, 10, 4), ...serie("A", depois, 10, 8), ...serie("B", antes, 10, 4), ...serie("B", depois, 10, 8)];
ok(R.eficacia(rec, ts2).estado === "sem-diferenca", "todos melhoraram igual: sem diferença clara");

// 4. Tópico também recomendado não serve de comparação.
ok(R.eficacia(rec, ts, { excluir: new Set(["B"]) }).numeros.comparacao === null, "tópico recomendado fica fora da comparação");

// 5. Sem tópico e piora.
ok(R.eficacia(R.novaRecomendacao({ titulo: "Dormir mais", decisao: "recusada" }, new Date(em)), ts).estado === "sem-topico", "sem tópico: não mede");
const ts3 = [...serie("A", antes, 10, 8), ...serie("A", depois, 10, 4), ...serie("B", antes, 10, 8), ...serie("B", depois, 10, 8)];
ok(R.eficacia(rec, ts3).estado === "indicio-piora", "80→40 contra 80→80: indício de piora");
ok(R.novaRecomendacao({ titulo: "x", decisao: "qualquer" }).decisao === "recusada", "decisão desconhecida = recusada");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: recomendações com contexto, decisão e eficácia como indício (amostra mínima, comparação com tópicos parecidos)");
