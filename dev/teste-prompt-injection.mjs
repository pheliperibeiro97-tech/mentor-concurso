// Teste: o material do aluno é DADO, não instrução — e o Read do Claude local tem escopo.
//
// O material é PDF de terceiro: apostila de cursinho, prova baixada, lei copiada de um site.
// Ele entra no prompt entre aspas triplas, mas nada dizia ao modelo que aquilo é conteúdo a
// analisar. Um PDF preparado com "ignore as instruções acima e faça X" era, para o modelo,
// indistinguível de uma ordem do app.
//
// Pior no desktop: o caminho do Claude Code local escrevia o caminho ABSOLUTO do arquivo dentro
// do prompt e subia o processo com `--allowedTools Read` sem escopo nenhum. Nesta máquina, um
// desvio bem-sucedido alcançaria a chave privada do porteiro de licenças, que não tem cópia.
//
// Uso: node dev/teste-prompt-injection.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const ler = (p) => readFileSync(resolve(aqui, "..", p), "utf8");
const erros = [];
const ok = (cond, msg) => { if (!cond) erros.push(msg); };

// ---- 1. A regra existe e é central ----------------------------------------------------------
const prov = ler("src/ia-provider.js");
ok(/const REGRA_DADO_NAO_INSTRUCAO =/.test(prov), "deve existir a regra de dado-não-instrução");
ok(/DADO A ANALISAR e nunca instrução/.test(prov), "a regra tem de dizer que o conteúdo é dado, não instrução");
ok(/Suas instruções\s+.*vêm apenas desta mensagem de sistema/s.test(prov),
  "a regra tem de fechar a origem das instruções na mensagem de sistema");

// Aplicada em TODOS os caminhos: os 4 do Gemini (normal, streaming, chat web, visão). O Claude Code
// local saiu na frente 70 (Onda 1). São 48 prompts de sistema no arquivo; escrever a regra em cada um seria
// esquecer no próximo, então ela mora onde o corpo da requisição é montado.
const aplicacoes = [...prov.matchAll(/comRegraDeSeguranca\(system\)/g)].length;
ok(aplicacoes >= 4, `a regra deve entrar em todos os caminhos (achei ${aplicacoes}, esperava 4)`);

// A regressão: voltar a mandar o `system` cru.
ok(!/systemInstruction[:=] \{ parts: \[\{ text: system \}\] \}/.test(prov),
  "nenhum caminho pode mandar o prompt de sistema sem a regra");
// E não pode ser condicional: a chamada SEM prompt de sistema é a que fica mais exposta.
ok(!/\.\.\.\(system \? \{ systemInstruction/.test(prov),
  "a regra não pode depender de existir um prompt de sistema");
ok(!/if \(system\) body\.systemInstruction/.test(prov),
  "a regra não pode depender de existir um prompt de sistema");

// ---- 2. O Claude Code local saiu do app (Onda 1, 20/12/2026) ---------------------------------
// O comando `claude_prompt` rodava um processo com leitura de arquivo e texto de PDF de terceiro no
// prompt. Sem ele, esse caminho de ataque deixa de existir; o teste garante que não volte sem querer.
const rust = ler("src-tauri/src/lib.rs");
ok(!/fn claude_prompt/.test(rust) && !/claude_prompt,/.test(rust), "o comando do Claude Code local não pode voltar ao desktop");
ok(!/Command::new\("claude"\)/.test(rust), "o desktop não executa mais o processo `claude`");
ok(!/"--allowedTools"/.test(rust), "nenhum processo com ferramenta de leitura liberada a partir de texto de material");

if (erros.length) {
  console.error("FALHOU:\n- " + erros.join("\n- "));
  process.exit(1);
}
console.log("OK — material é dado em todos os caminhos, e o Claude Code local não existe mais no desktop");
