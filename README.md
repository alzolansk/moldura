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

- Aponte a câmera: um retângulo tracejado aparece com o frame sugerido e um ponto marca o assunto.
- Siga a frase e a seta ("mova para a esquerda", "aproxime", "nivele o horizonte").
- Quando o visor encaixa, o frame fica verde, o iPhone vibra e a foto sai depois de meio segundo (botão AUTO).
- Toque no frame para travar a sugestão. Toque de novo para liberar.
- Modos: Auto, Terços e Centro. Proporções: 4:3, 3:2, 1:1 e 9:16.
- Atalhos de zoom sobre o visor (,5 / 1× / 2 / 3 / 5, conforme o iPhone): cada um usa uma lente física ou o 2x de resolução nativa do sensor de 48 MP, como no app Câmera.
- Ajustes (engrenagem): sensibilidade do encaixe, vibração, grade, captura automática e salvar também o recorte.

## Desenvolvimento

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
