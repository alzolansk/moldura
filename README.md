# Moldura

App de câmera para iPhone que lê a cena no aparelho e desenha o enquadramento recomendado. Você move o celular até o visor encaixar no frame e a foto sai sozinha.

Planejamento completo: Doc "Moldura: planejamento do app de enquadramento".

## Instalar no iPhone (Sideloadly)

1. Abra a aba **Actions** do repositório, entre na última execução verde de **iOS IPA (sem assinatura)** e baixe o artefato **Moldura-ipa**.
2. Descompacte o zip: dentro está o `Moldura.ipa`.
3. No Sideloadly (Windows), arraste o `Moldura.ipa`, escolha o Apple ID e clique em Start.
4. No iPhone: Ajustes > Geral > VPN e Gerenciamento de Dispositivo > confie no seu Apple ID.

Para gerar um build novo: Actions > iOS IPA > Run workflow, ou crie uma tag `moldura-v*` (a tag também publica o `.ipa` numa Release).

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

- `npm run bench` roda o motor em fotos reais (só os mapas, sem as fotos) e confere o resultado esperado. Veja [bench/COMO_USAR.md](bench/COMO_USAR.md).

```bash
npm ci
npm run typecheck
npm test                 # motor de enquadramento (Jest)
npm run prebuild:check   # confere que o projeto iOS é gerado
```

- `modules/moldura-camera/`: módulo Swift (AVFoundation, Vision, CoreMotion, Photos).
- `src/engine/`: motor em TypeScript (cena, candidatos, nota, estabilização, guias).
- `src/ui/`: tela da câmera, frame, guias, ajustes e permissões.
- `.github/workflows/ios-ipa.yml`: build sem assinatura no Mac do GitHub Actions.
