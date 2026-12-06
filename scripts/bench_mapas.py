#!/usr/bin/env python3
"""
Gera um caso de benchmark (bench/casos.json) a partir de uma foto, sem guardar a foto.

O que sai são só números: mapa de atenção 34x34, mapa de brilho 34x34, luz média, caixas e a
posição do celular. O mapa de atenção é uma imitação do modelo da Apple (que só roda no iPhone):
contraste de cor, brilho, saturação e resíduo espectral, com leve peso no centro.

Uso:
  python3 scripts/bench_mapas.py FOTO --id nome --descricao "..." [opções] [--adicionar]

Posição do celular quando a foto foi tirada:
  --posicao empe | deitado-esquerda | deitado-direita
      deitado-esquerda = topo do celular para a esquerda (o mais comum, botão lateral para cima).
  --inclinacao GRAUS   horizonte torto na foto; positivo = lado direito mais baixo.

Caixas, em coordenadas da FOTO como ela aparece (0..1, x y largura altura, origem em cima à esquerda):
  --pessoa x,y,w,h     (pode repetir)   o que o detector de pessoas do iPhone acharia
  --animal x,y,w,h     (pode repetir)   o que o detector de animais acharia
  --objeto x,y,w,h     (pode repetir)   objetos salientes (Vision), inclusive neon, sol, letreiro
  --rotulo id:conf     (pode repetir)   rótulos do classificador, ex. --rotulo dog:0.85 --rotulo outdoor:0.9

Resultado esperado (o que você acha certo; o benchmark acusa quando o motor discorda):
  --aprova / --sugere
  --mensagem "texto exato"   --mensagem-comeca "Mova o celular"   --motivo-contem "nos terços"
  --rotulo-esperado leitor   --recorte-inteiro

Sem --adicionar, imprime o caso. Com --adicionar, grava em bench/casos.json (troca se o id já existe).
Precisa de: pip install numpy pillow
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter, ImageOps

ROLL = {'empe': 0.0, 'deitado-esquerda': -90.0, 'deitado-direita': 90.0}


def blur(a, r=1):
    out = np.zeros_like(a)
    p = np.pad(a, r, mode='edge')
    for dy in range(2 * r + 1):
        for dx in range(2 * r + 1):
            out += p[dy:dy + a.shape[0], dx:dx + a.shape[1]]
    return out / ((2 * r + 1) ** 2)


def heat_map(im):
    """Imitação do mapa de atenção, 34x34, na tela em pé."""
    small = im.resize((64, 85))
    arr = np.asarray(small, dtype=np.float64) / 255
    g = arr.mean(2)
    f = np.fft.fft2(g)
    amp = np.log(np.abs(f) + 1e-9)
    sr = np.abs(np.fft.ifft2(np.exp(amp - blur(amp, 1) + 1j * np.angle(f)))) ** 2
    sr = blur(blur(sr, 2), 2)
    sr /= sr.max()
    lab = np.asarray(small.convert('LAB'), dtype=np.float64)
    cc = blur(np.sqrt(((lab - lab.reshape(-1, 3).mean(0)) ** 2).sum(2)), 2)
    cc /= cc.max()
    sat = blur(np.asarray(small.convert('HSV'), dtype=np.float64)[..., 1] / 255, 2)
    br = blur(g, 2)
    br = (br - br.min()) / (br.max() - br.min() + 1e-9)
    sal = 0.35 * sr + 0.3 * cc + 0.2 * br + 0.15 * sat
    yy, xx = np.mgrid[0:85, 0:64]
    sal = sal * (0.6 + 0.4 * np.exp(-(((xx - 32) / 40) ** 2 + ((yy - 42) / 55) ** 2)))
    sal = blur(sal, 2)
    sal -= sal.min()
    sal /= sal.max()
    sal = sal ** 2
    img = Image.fromarray((sal * 255).astype(np.uint8)).resize((34, 34), Image.BILINEAR)
    return np.asarray(img, dtype=np.float64) / 255


def bright_map(im):
    """Brilho do ponto mais claro de cada célula (maior canal), como o iPhone calcula."""
    big = im.resize((544, 544), Image.BILINEAR).filter(ImageFilter.MaxFilter(7))
    a = np.asarray(big.resize((136, 136), Image.BOX), dtype=np.float64).max(2) / 255
    return a.reshape(34, 4, 34, 4).max(axis=(1, 3))


def to_screen(box, posicao):
    """Caixa na foto (como aparece) para a tela em pé, onde o motor trabalha."""
    x, y, w, h = box
    if posicao == 'deitado-esquerda':
        return [round(1 - y - h, 4), x, h, w]
    if posicao == 'deitado-direita':
        return [y, round(1 - x - w, 4), h, w]
    return [x, y, w, h]


def parse_box(text):
    v = [float(p) for p in text.split(',')]
    if len(v) != 4:
        raise argparse.ArgumentTypeError('caixa precisa de x,y,w,h')
    return v


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('foto')
    ap.add_argument('--id', required=True)
    ap.add_argument('--descricao', required=True)
    ap.add_argument('--posicao', choices=ROLL.keys(), default=None)
    ap.add_argument('--inclinacao', type=float, default=0.0)
    ap.add_argument('--pessoa', type=parse_box, action='append', default=[])
    ap.add_argument('--animal', type=parse_box, action='append', default=[])
    ap.add_argument('--objeto', type=parse_box, action='append', default=[])
    ap.add_argument('--rotulo', action='append', default=[])
    g = ap.add_mutually_exclusive_group()
    g.add_argument('--aprova', action='store_true')
    g.add_argument('--sugere', action='store_true')
    ap.add_argument('--mensagem')
    ap.add_argument('--mensagem-comeca')
    ap.add_argument('--motivo-contem')
    ap.add_argument('--rotulo-esperado')
    ap.add_argument('--recorte-inteiro', action='store_true')
    ap.add_argument('--adicionar', action='store_true')
    a = ap.parse_args()

    im = ImageOps.exif_transpose(Image.open(a.foto)).convert('RGB')
    posicao = a.posicao or ('empe' if im.height >= im.width else 'deitado-esquerda')
    # A tela do app fica sempre em pé: com o celular deitado, ela vê a foto girada.
    tela = {'empe': im, 'deitado-esquerda': im.rotate(-90, expand=True), 'deitado-direita': im.rotate(90, expand=True)}[posicao]

    px = np.asarray(im, dtype=np.float64) / 255
    luz = {
        'lum': round(float((0.299 * px[..., 0] + 0.587 * px[..., 1] + 0.114 * px[..., 2]).mean()), 4),
        'warmth': round(float(px[..., 0].mean() - px[..., 2].mean()), 4),
    }
    # Horizonte com o lado direito mais baixo = celular girado no sentido anti-horário = roll menor.
    roll = ROLL[posicao] - a.inclinacao
    rotulos = []
    for r in a.rotulo:
        rid, _, conf = r.partition(':')
        rotulos.append({'id': rid, 'confidence': float(conf or 0.8)})

    esperado = {}
    if a.aprova or a.sugere:
        esperado['aprova'] = bool(a.aprova)
    if a.mensagem:
        esperado['mensagem'] = a.mensagem
    if a.mensagem_comeca:
        esperado['mensagemComeca'] = a.mensagem_comeca
    if a.motivo_contem:
        esperado['motivoContem'] = a.motivo_contem
    if a.rotulo_esperado:
        esperado['rotulo'] = a.rotulo_esperado
    if a.recorte_inteiro:
        esperado['recorteInteiro'] = True

    cena = {
        'heat': heat_map(tela).flatten().round(4).tolist(),
        'heatSize': 34,
        'bright': bright_map(tela).flatten().round(3).tolist(),
        'light': luz,
        'width': 1,
        'height': 1,
        'gz': 0.05,
        'rot': 0.03,
        'roll': round(roll, 2),
        'boxes': [to_screen(b, posicao) for b in a.objeto + a.pessoa + a.animal],
        'labels': rotulos,
    }
    if a.pessoa:
        cena['people'] = [to_screen(b, posicao) for b in a.pessoa]
    if a.animal:
        cena['animals'] = [to_screen(b, posicao) for b in a.animal]

    caso = {
        'id': a.id,
        'descricao': a.descricao,
        'origem': 'bench_mapas.py: mapa de atenção aproximado' + (', caixas à mão' if cena['boxes'] else ', sem caixas'),
        'cena': cena,
        'esperado': esperado,
    }

    if not a.adicionar:
        json.dump(caso, sys.stdout, ensure_ascii=False)
        print()
        return
    path = os.path.join(os.path.dirname(__file__), '..', 'bench', 'casos.json')
    data = json.load(open(path))
    data['casos'] = [c for c in data['casos'] if c['id'] != a.id] + [caso]
    s = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('{"id":', '\n  {"id":')
    open(path, 'w').write(s + '\n')
    print(f'caso "{a.id}" gravado em bench/casos.json ({len(data["casos"])} casos)')


if __name__ == '__main__':
    main()
