// Testes de navegador da v0.24l (índice, formatos Office, leitura com IA simulada).
// Uso: npm run test:e2e   (ver dev/e2e/README.md: precisa do app rodando em E2E_APP e do Edge/Chromium)
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
const aqui = path.dirname(fileURLToPath(import.meta.url));
const APP = process.env.E2E_APP || "http://localhost:1420";
try { const r = await fetch(APP); if (!r.ok) throw new Error(String(r.status)); }
catch (e) { console.error(`O app não respondeu em ${APP}. Rode «npm run dev» em outro terminal (ou defina E2E_APP).`); process.exit(2); }
let falhas = 0;
for (const t of ["e2e-indice.mjs", "e2e-office.mjs", "e2e-leitura.mjs", "e2e-chat-anexos.mjs", "e2e-chat-fluxos.mjs", "e2e-leitor-pdf.mjs", "e2e-v027.mjs", "e2e-v028.mjs", "e2e-v028b.mjs", "e2e-v029.mjs", "e2e-v030a.mjs", "e2e-v030b.mjs", "e2e-v030c.mjs", "e2e-v030d.mjs", "e2e-v031.mjs", "e2e-op-impressao.mjs", "e2e-piscar.mjs", "e2e-chat-conversa.mjs", "e2e-chat-complemento.mjs", "e2e-fc-decisao.mjs", "e2e-questoes-decisao.mjs", "e2e-questoes-reais.mjs", "e2e-partes-material.mjs", "e2e-tarefas-semdia.mjs", "e2e-tela-mentor.mjs", "e2e-mentor-analise.mjs", "e2e-largura.mjs", "e2e-foco-flutuantes.mjs", "e2e-foco-acoes-avisos.mjs", "e2e-consistencia-63.mjs", "e2e-escopo-64.mjs", "e2e-interface-66.mjs", "e2e-pendencias-67.mjs", "e2e-editor-68a.mjs", "e2e-caderno-68b.mjs", "e2e-sem-aspas-68c.mjs", "e2e-grifo-rolagem-36.mjs", "e2e-pdf-invisivel-69.mjs", "e2e-revinculacao-pc.mjs", "e2e-selo-pdf-vinculado.mjs"]) {
  console.log(`\n=== ${t}`);
  const r = spawnSync(process.execPath, [path.join(aqui, t), ...process.argv.slice(2)], { stdio: "pipe", encoding: "utf8" });
  const saida = (r.stdout || "") + (r.stderr || "");
  console.log(saida.trim().split("\n").filter((l) => /^(OK|FALHA)|OK, |Error/.test(l)).join("\n"));
  const m = /(\d+) OK, (\d+) FALHA/.exec(saida);
  if (r.status !== 0 || !m || +m[2] > 0) falhas++;
}
console.log(falhas ? `\n${falhas} arquivo(s) de teste com falha.` : "\nTodos os testes de navegador passaram.");
process.exit(falhas ? 1 : 0);
