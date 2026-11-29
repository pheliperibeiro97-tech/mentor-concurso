// `npm test` — roda a suíte inteira e devolve código de saída diferente de zero se algo quebrar.
//
// Existe porque os testes estavam escritos e ninguém os disparava: dependiam de alguém lembrar
// de rodar `node dev/teste-x.mjs` um por um. Foi assim que três testes de sincronização ficaram
// quebrados sem ninguém notar (um `import` novo em `sync.js` que o harness deles não copiava).
//
// Uso: npm test  ·  npm test -- --so=cofre,gabarito
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, "..");

// Estes dois dependem de arquivos de dados que não estão no repositório (`base-edital.json` e
// companhia). Ficam de fora por padrão para o `npm test` significar algo: uma suíte que sempre
// tem duas falhas conhecidas ensina a ignorar falhas.
const SEM_DADOS = new Set(["teste-trilha.mjs", "teste-incidencia.mjs"]);

// Defeitos REPRODUZIDOS e ainda não corrigidos. O teste afirma o comportamento certo, então
// hoje falha — e essa falha não derruba a suíte. Se ele passar, a suíte FALHA de propósito:
// o defeito foi corrigido e o nome tem de sair daqui para o teste virar proteção de verdade.
// Uma lista que só cresce vira o mesmo "ignore as falhas" que SEM_DADOS evita.
const FALHA_ESPERADA = new Map([
  ["teste-sync-divergencia.mjs", "A1: edição divergente perde dado; corrigido pela mesclagem por item"],
]);

const filtro = (process.argv.find((a) => a.startsWith("--so=")) || "").slice(5).split(",").filter(Boolean);

const arquivos = readdirSync(aqui)
  .filter((f) => f.startsWith("teste-") && f.endsWith(".mjs"))
  .filter((f) => !SEM_DADOS.has(f))
  .filter((f) => !filtro.length || filtro.some((p) => f.includes(p)))
  .sort();

let falharam = [];
let esperadas = 0;
const t0 = Date.now();
for (const f of arquivos) {
  const nome = f.replace(/^teste-|\.mjs$/g, "");
  const r = spawnSync(process.execPath, [resolve(aqui, f)], { cwd: raiz, encoding: "utf8" });
  const ok = r.status === 0;
  if (FALHA_ESPERADA.has(f)) {
    if (ok) {
      process.stdout.write(`  PASSOU ${nome}: estava como falha esperada (${FALHA_ESPERADA.get(f)}). Tire-o de FALHA_ESPERADA.\n`);
      falharam.push(nome);
    } else {
      process.stdout.write(`  xfail ${nome}: ${FALHA_ESPERADA.get(f)}\n`);
      esperadas++;
    }
    continue;
  }
  process.stdout.write(`${ok ? "  ok  " : "  FALHA"} ${nome}\n`);
  if (!ok) {
    falharam.push(nome);
    // A saída do que falhou aparece na hora: procurar depois qual foi é atrito que faz a
    // pessoa parar de rodar a suíte.
    const saida = ((r.stdout || "") + (r.stderr || "")).trim();
    if (saida) process.stdout.write(saida.split("\n").map((l) => "         " + l).join("\n") + "\n");
  }
}

const seg = ((Date.now() - t0) / 1000).toFixed(1);
if (falharam.length) {
  console.error(`\n${falharam.length} de ${arquivos.length} falharam em ${seg}s: ${falharam.join(", ")}`);
  process.exit(1);
}
console.log(
  `\n${arquivos.length - esperadas} testes passaram em ${seg}s.` +
    (esperadas ? ` ${esperadas} falha(s) esperada(s), de defeito conhecido.` : "")
);
if (SEM_DADOS.size) console.log(`(fora da suíte, por falta de arquivos de dados: ${[...SEM_DADOS].join(", ")})`);
