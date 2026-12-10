# Testes de navegador (v0.24l)

Exercitam a interface de verdade: o índice «Neste resumo» e os links, os formatos Office em
«Várias fontes» (incluindo o arquivo-bomba junto com arquivos bons) e a leitura com IA (PDF
escaneado e misto, imagens, cota no meio, «parar», «Ler as que faltaram», figuras e o resumo do
material inteiro). A IA é **simulada** (a rota do Gemini é interceptada): nenhuma chave é usada e
nada sai da máquina; o resto da rede fica bloqueado.

A lógica desses fluxos também está coberta na suíte comum (`npm test`), sem navegador:
`dev/teste-office-parser.mjs`, `dev/teste-leitura-fontes.mjs`, `dev/teste-office.mjs`.

## Como rodar

1. Arquivos grandes/problemáticos (uma vez; ficam em `dev/fixtures-office/.gerados/`, fora do git):

   ```
   py -3 -m pip install openpyxl python-pptx pymupdf pillow
   py -3 dev/fixtures-office/gerar-office.py
   py -3 dev/fixtures-office/gerar-leitura.py
   ```

   Os arquivos pequenos já estão versionados em `dev/fixtures-office/`.

2. Em um terminal: `npm run dev` (app em http://localhost:1420).
3. Em outro: `npm run test:e2e` (capturas em `%TEMP%/mentor-e2e`, ou passe a pasta como argumento).

Todo teste abre o navegador com `abrirPerfil` (`perfil.mjs`), que apaga o perfil temporário ao terminar, mesmo se o teste quebrar. Ele também isola o perfil: sem rede externa para o próprio navegador, sem login com a conta do Windows, sem sincronização e sem importação do histórico. Ao fechar, confere se nada disso entrou; se entrou, o arquivo de teste falha. Scripts de captura também devem abrir por aqui, nunca com `launchPersistentContext` direto.

Variáveis: `E2E_APP` (endereço do app), `E2E_CANAL` (`msedge`, padrão; `chromium` no Linux).
