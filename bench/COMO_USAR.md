# Benchmark e preview de fotos da Moldura

Duas ferramentas para ver o que a Moldura faria com uma foto, sem iPhone:

- **benchmark** (`npm run bench`): roda o motor de composição inteiro (leitura da cena, alvo,
  aprovação, mensagens) em cada caso e confere se o resultado bate com o que a gente espera.
  Serve para ver se uma mudança no motor melhorou ou piorou alguma foto.
- **preview** (`npm run preview`): abre o app de verdade no navegador, com a foto no lugar da
  câmera, toca em ✦ e tira prints da tela: o alvo, o rótulo, "Composição boa" e o motivo.

O caminho de uma foto nova: **foto → `bench_mapas.py --adicionar` → `npm run bench` → `npm run preview`**.

As fotos **não** ficam no repositório (ele é público). Guarde-as em `bench/fotos/<id>.jpg`, pasta
que o git ignora, ou passe o caminho direto para os scripts. Cada caso guarda só números: o mapa de atenção 34x34,
o mapa de brilho 34x34, a luz média, as caixas de pessoas, animais e objetos, os rótulos do
classificador e a posição do celular. Isso basta para o motor, mas não dá para ver a foto.

## Rodar

```bash
npm install
npm run bench
```

Imprime uma tabela e roda as verificações. O mesmo benchmark também roda no `npm test` e no CI,
então uma mudança que quebre o resultado esperado de uma foto aparece como teste falhando.

Colunas da tabela:

| coluna | o que é |
|---|---|
| resultado | `aprova` (travou em verde, "Composição boa") ou `sugere` (mostrou um alvo para seguir) |
| mensagem | a linha principal no fim da simulação |
| motivo | a segunda linha logo que aprova, ex. "leitor nos terços, nível ok" |
| luz | o comentário de luz que aparece depois do motivo |
| rótulo | o nome do assunto |
| recorte | o alvo final na foto, `[x, y, largura, altura]` de 0 a 1; `[0,0,1,1]` é a foto inteira |
| objetos | o que o motor viu: `person`, `animal`, `object`, `light`; `*` marca o assunto principal |

## Os casos atuais

| id | cena | esperado |
|---|---|---|
| sala | TV ao fundo, pernas em primeiro plano, em pé | sugere mudança ("Mova o celular…") |
| bike | bicicleta pequena numa parede vazia, deitado | aprova, bicicleta nos terços |
| sol-torto | pôr do sol com veleiro, horizonte torto 3° | pede "Nivele o horizonte" sem mexer no quadro |
| sol-nivelado | a mesma cena nivelada | aprova |
| cachorros | dois cachorros longe um do outro, deitado | aprova, rótulo "cachorros", todos no quadro |
| leitor | senhor lendo num banco, neon estourado no canto | aprova, "leitor nos terços, nível ok" |

## Adicionar uma foto

1. Copie a foto para `bench/fotos/<id>.jpg` (JPG ou PNG; HEIC do iPhone precisa virar JPG antes).
   Anote, olhando a foto como ela aparece:
   - **posição do celular**: em pé, deitado com o topo para a esquerda (o comum) ou para a direita;
   - **inclinação** do horizonte, se estiver torto (positivo = lado direito mais baixo);
   - **caixas** em frações da foto, `x,y,largura,altura` com origem em cima à esquerda:
     pessoas, animais e objetos que chamam atenção (inclua fontes de luz como neon, sol e letreiro
     como `--objeto`; o motor descobre sozinho que são luz pelo mapa de brilho);
   - **rótulos** que o classificador do iPhone provavelmente daria (`dog`, `adult`, `book`,
     `sunset_sunrise`, `outdoor`…), com uma confiança de 0 a 1;
   - **o que você acha certo**: aprovar ou sugerir, e se quiser, um trecho da mensagem ou do motivo.

2. Gere o caso (precisa de `pip install numpy pillow`):

```bash
python3 scripts/bench_mapas.py bench/fotos/leitor.jpg \
  --id leitor --descricao "Senhor lendo num banco, neon no canto" \
  --posicao deitado-esquerda \
  --pessoa 0.08,0.51,0.29,0.42 --objeto 0.73,0,0.23,0.14 \
  --rotulo outdoor:0.9 --rotulo adult:0.8 --rotulo book:0.5 \
  --aprova --motivo-contem "leitor nos terços" \
  --adicionar
```

   Sem `--adicionar`, só imprime o caso. Com `--adicionar`, grava em `bench/casos.json`
   (substitui se o id já existir). A foto não é copiada para lugar nenhum.

3. Rode `npm run bench` e veja se o motor concorda.

4. Veja na tela: `npm run preview -- leitor` (próxima seção).

Opções de resultado esperado: `--aprova` ou `--sugere`, `--mensagem "texto exato"`,
`--mensagem-comeca "Mova o celular"`, `--motivo-contem "nos terços"`, `--rotulo-esperado leitor`,
`--recorte-inteiro`. Veja `python3 scripts/bench_mapas.py --help`.

## Ver na tela (preview)

```bash
npm run preview -- leitor                       # usa bench/fotos/leitor.jpg
npm run preview -- leitor ~/Downloads/foto.jpg  # ou qualquer caminho
npm run preview -- sol-torto --roll -90         # troca a inclinação (aqui: já nivelado, deitado)
npm run preview -- --todos                      # todo caso que tiver foto em bench/fotos/
```

Exporta o app para a web (uns 10 a 30 s), serve numa porta local, abre num iPhone de 393x852
pontos com o Chromium do Playwright e grava em `.preview/prints/`:

| arquivo | o que mostra |
|---|---|
| `<caso>-1-leitura.png` | 1 s depois de tocar em ✦, lendo a cena |
| `<caso>-2-resultado.png` | o fim da leitura: alvo amarelo para seguir, ou mira verde com "Composição boa" e o motivo |
| `<caso>-3-deitado.png` | só com o celular deitado: o mesmo resultado girado, com a foto em pé |

No terminal sai também o texto que ficou na tela. O caso precisa estar em `bench/casos.json`
antes (passo 2 acima): é de lá que vem a cena; a foto é só o fundo. Por isso o preview mostra o
que o motor faz com aqueles mapas e caixas, desenhado sobre a foto.

O preview precisa do Playwright com Chromium. Nas sessões do Claude Code na nuvem ele já vem
instalado. Em outra máquina: `npm i -D playwright && npx playwright install chromium`.

Para mexer à mão no navegador: `npx expo start --web` e abra `http://localhost:8081/?caso=leitor&foto=<url da foto>`.
Parâmetros: `caso`, `foto`, `roll` e `auto=1` (liga a captura automática).

## Limites

- **Mapa de atenção aproximado.** O modelo de atenção da Apple só roda no iPhone. O script usa
  uma imitação (contraste de cor, brilho, saturação). Às vezes ela espalha a atenção onde o
  iPhone não espalharia; no `sol-torto` o mapa foi feito à mão (sol e barco) por isso.
- **Caixas e rótulos são palpites.** No iPhone eles vêm dos detectores do Vision. Aqui alguém
  escreve à mão o que acha que o Vision veria.
- **Sem imagens no repositório.** O benchmark compara frases, rótulos e recortes. Para ver o
  alvo desenhado sobre a foto, rode o preview com a foto na sua máquina ou na sessão.
- **Preview não é o iPhone.** Zoom das lentes, foco, exposição, vibração e o editor de estilos
  são imitações no navegador. O que vale ali é o alvo, o rótulo e as frases.
- **O teste de verdade é no iPhone.** Um caso passando aqui quer dizer que o motor faz o que a
  gente espera com essas entradas, não que o iPhone vai produzir exatamente essas entradas.

## Pedir numa sessão nova

Os pedidos abaixo funcionam numa sessão do Claude Code sem contexto nenhum. Anexe as fotos na
conversa quando o pedido falar de foto.

Testar uma foto no app (o mais comum):

> No repo alzolansk/moldura, siga bench/COMO_USAR.md para testar esta foto no app. Salve em
> bench/fotos/, crie o caso com scripts/bench_mapas.py (estime caixas, posição do celular e
> rótulos olhando a foto), rode npm run bench e npm run preview, e me mande os prints e a linha
> da tabela. O que eu espero: [ex.: "deve aprovar, pessoa nos terços"]. Não suba a foto para o
> repositório.

Várias fotos de uma vez:

> No repo alzolansk/moldura, siga bench/COMO_USAR.md para cada foto anexada: crie um caso por
> foto, rode npm run bench e npm run preview -- --todos, e me mande os prints e uma tabela dizendo
> em quais o motor fez o que eu esperaria e em quais não, com o motivo. Não suba as fotos.

Rodar e comparar:

> No repo alzolansk/moldura, leia bench/COMO_USAR.md e rode npm run bench. Me mostre a tabela e
> diga se algum caso mudou em relação ao esperado e por quê.

Mudar o motor sem piorar as fotos:

> No repo alzolansk/moldura, quero [mudança]. Antes e depois, rode npm run bench e me mostre
> quais casos mudaram de resultado. Se eu anexar fotos, mande os prints do preview antes e depois.
