# Moldura

App de câmera para iPhone que lê a cena no aparelho e desenha o enquadramento recomendado. Você move o celular até o visor encaixar no frame e a foto sai sozinha.

Planejamento completo: Doc "Moldura: planejamento do app de enquadramento".

## Instalar no iPhone (Sideloadly)

1. Baixe o `Moldura.ipa`:
   - **última versão da main**: aba **Releases** do repositório, release **Moldura x.y.z (última da main)**, arquivo `Moldura.ipa`;
   - **versão numerada**: Releases, tag `moldura-vX.Y`;
   - **qualquer outro branch**: aba **Actions**, última execução verde de **iOS IPA (sem assinatura)**, artefato **Moldura-ipa** (vem num zip, descompacte).
2. No Sideloadly (Windows ou Mac), arraste o `Moldura.ipa`, escolha o Apple ID e clique em Start.
3. No iPhone: Ajustes > Geral > VPN e Gerenciamento de Dispositivo > confie no seu Apple ID.

Com Apple ID gratuito o app vale 7 dias; depois é só instalar de novo pelo Sideloadly.

## Como usar

1. Aponte a câmera e toque em **✦**. Segure firme: a contagem 3, 2, 1 lê a cena.
2. Aparece um **alvo amarelo** com o nome do assunto. Siga a frase embaixo do visor ("Mova o celular para a direita").
3. Com o alvo centralizado, o app **dá o zoom sozinho** até encaixar.
4. Encaixou: a mira fica **verde**, o iPhone vibra, aparece um comentário sobre a luz e a foto sai (captura automática nos ajustes).
5. No editor, escolha um **estilo** (Natural, Vívido, Dourado, Quente, Frio, Suave, Filme, Arquivo, P&B) e toque em **Salvar**, ou em **Apagar**.

- Atalhos de zoom (,5× / 1× / 2× / 3× / 5×, conforme o iPhone) usam as lentes físicas ou o 2x de resolução nativa do sensor de 48 MP.
- Proporção (3:4, 4:5, 1:1, 9:16) e grade no menu do canto do visor. Composição, sensibilidade, vibração e recorte na engrenagem.
- Toque em ✕ para cancelar a leitura e em ↻ para ler outra cena.
- Assunto principal: pessoa, depois animal, depois objeto ("leitor" ganha de "livro"). Com vários do mesmo tipo (dois cachorros), o alvo mantém todos.
- Fontes de luz (neon, letreiro, janela estourada, sol) podem aparecer, mas nunca obrigam o alvo a incluir.
- Quando o quadro atual já está perto do melhor, a tela mostra **Composição boa** e o motivo ("leitor nos terços, nível ok").
- A captura automática só dispara depois de cerca de 1 segundo travado com o celular parado.
- Funciona com o celular deitado: a tela fica em pé como na Câmera do iPhone, mas os ícones giram, a frase corre pela borda de baixo, as direções seguem o que você vê e a foto sai na horizontal.

## Desenvolvimento

Precisa de Node 22. O app só roda de verdade num iPhone (a câmera e o Vision são nativos); no
computador dá para rodar os testes, o benchmark e o preview no navegador.

```bash
npm ci
npm run typecheck
npm test                 # motor de enquadramento e benchmark (Jest)
npm run bench            # tabela do benchmark de fotos
npm run preview -- leitor bench/fotos/leitor.jpg   # prints da tela por cima de uma foto
npm run prebuild:check   # confere que o projeto iOS é gerado
```

- **Benchmark e preview**: [bench/COMO_USAR.md](bench/COMO_USAR.md) explica como mandar uma foto e ver o
  que a Moldura sugeriria, em números (`npm run bench`) e em prints da tela (`npm run preview`).
  As fotos ficam em `bench/fotos/`, que o git ignora: o repositório é público.
- **Testar no iPhone pelo Mac** (opcional): `npx expo prebuild --platform ios` e depois
  `npx expo run:ios --device` com o iPhone no cabo. Sem Mac, use o IPA do GitHub Actions.

### Como sai um build novo

O workflow `.github/workflows/ios-ipa.yml` roda typecheck e testes no Ubuntu e, se passarem,
compila o `Moldura.ipa` sem assinatura num Mac do GitHub (uns 15 minutos).

| quando | o que sai |
|---|---|
| push na `main` | release **última da main** atualizada com o `Moldura.ipa` (link fixo, sempre o mais novo) |
| push em `claude/**` | artefato **Moldura-ipa** na execução do Actions |
| tag `moldura-vX.Y` | release com o nome da tag e o `Moldura.ipa` |
| Actions > Run workflow | artefato **Moldura-ipa** do branch escolhido |

Um push novo no mesmo branch cancela o build que ainda estava rodando. Mudanças só em `.md` não geram build.

Para lançar uma versão numerada:

1. Suba o número em `package.json` (`version`), `app.json` (`expo.version`) e no rodapé de `src/ui/SettingsSheet.tsx`.
2. Faça o commit e o push na `main`.
3. `git tag moldura-v0.6 && git push origin moldura-v0.6`.

### Onde fica cada coisa

- `modules/moldura-camera/`: módulo Swift (AVFoundation, Vision, CoreMotion, Photos). O
  `src/MolduraCamera.web.ts` troca a câmera por um caso do benchmark quando o app roda no navegador.
- `src/engine/`: motor em TypeScript (cena, candidatos, nota, estabilização, guias, fluxo, motivo).
- `src/ui/`: tela da câmera, frame, guias, ajustes e permissões.
- `bench/`: casos do benchmark (`casos.json`, só números) e o guia `COMO_USAR.md`.
- `scripts/bench_mapas.py`: transforma uma foto num caso do benchmark.
- `scripts/preview.cjs`: roda o app no navegador sobre uma foto e tira os prints.
- `tests/`: testes do motor e o benchmark.
