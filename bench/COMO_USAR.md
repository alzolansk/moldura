# Benchmark de fotos da Moldura

Roda o motor de composição inteiro (leitura da cena, alvo, aprovação, mensagens) em fotos reais
e confere se o resultado bate com o que a gente espera. Serve para ver se uma mudança no motor
melhorou ou piorou alguma foto.

As fotos **não** ficam no repositório. Cada caso guarda só números: o mapa de atenção 34x34,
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

1. Anote, olhando a foto como ela aparece:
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
python3 scripts/bench_mapas.py caminho/da/foto.jpg \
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

Opções de resultado esperado: `--aprova` ou `--sugere`, `--mensagem "texto exato"`,
`--mensagem-comeca "Mova o celular"`, `--motivo-contem "nos terços"`, `--rotulo-esperado leitor`,
`--recorte-inteiro`. Veja `python3 scripts/bench_mapas.py --help`.

## Limites

- **Mapa de atenção aproximado.** O modelo de atenção da Apple só roda no iPhone. O script usa
  uma imitação (contraste de cor, brilho, saturação). Às vezes ela espalha a atenção onde o
  iPhone não espalharia; no `sol-torto` o mapa foi feito à mão (sol e barco) por isso.
- **Caixas e rótulos são palpites.** No iPhone eles vêm dos detectores do Vision. Aqui alguém
  escreve à mão o que acha que o Vision veria.
- **Sem imagens.** O benchmark compara frases, rótulos e recortes. Ver o alvo desenhado por cima
  da foto exige a foto, que não está no repositório.
- **O teste de verdade é no iPhone.** Um caso passando aqui quer dizer que o motor faz o que a
  gente espera com essas entradas, não que o iPhone vai produzir exatamente essas entradas.

## Pedir numa sessão nova

Rodar e comparar:

> No repo alzolansk/moldura, branch claude/bold-ritchie-rg8c45, leia bench/COMO_USAR.md e rode
> npm run bench. Me mostre a tabela e diga se algum caso mudou em relação ao esperado e por quê.

Adicionar uma foto (anexe a foto na conversa):

> Adicione esta foto ao benchmark seguindo bench/COMO_USAR.md. Estime as caixas, a posição do
> celular e os rótulos olhando a foto. O que eu espero: [ex.: "deve aprovar, pessoa nos terços"].
> Rode npm run bench e me diga se o motor concorda. Não suba a foto para o repositório.

Mudar o motor sem piorar as fotos:

> No repo alzolansk/moldura, quero [mudança]. Antes e depois, rode npm run bench e me mostre
> quais casos mudaram de resultado.
