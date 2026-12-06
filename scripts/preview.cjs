#!/usr/bin/env node
/*
 * Mostra a tela da Moldura por cima de uma foto, sem iPhone: roda o app no navegador com a câmera
 * trocada por um caso do benchmark (bench/casos.json) e tira prints com o Playwright.
 *
 *   npm run preview -- <caso> [foto] [--roll N] [--saida pasta] [--rapido]
 *   npm run preview -- --todos
 *
 * <caso>    id em bench/casos.json (a cena: mapas, caixas, rótulos, posição do celular).
 * [foto]    a foto do caso. Sem ela, procura bench/fotos/<caso>.jpg|jpeg|png|webp.
 *           A foto só é copiada para .preview/ (fora do git), nunca para o repositório.
 * --roll N  troca a inclinação do celular (ex. --roll -90 para ver a cena já nivelada deitada).
 * --saida   pasta dos prints (padrão .preview/prints).
 * --rapido  reaproveita o app exportado da última vez (só use se nada no código ou nos casos mudou).
 * --todos   gera os prints de todo caso que tiver foto em bench/fotos/.
 *
 * Prints por caso:
 *   <caso>-1-leitura.png    1 s depois de tocar em ✦ (lendo a cena)
 *   <caso>-2-resultado.png  depois da leitura: alvo para seguir ou "Composição boa"
 *   <caso>-3-deitado.png    só se o celular estava deitado: o resultado girado, com a foto em pé
 *
 * Precisa do Playwright com Chromium (já vem nas sessões na nuvem do Claude Code;
 * em outra máquina: npm i -D playwright && npx playwright install chromium).
 */
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const dist = path.join(raiz, '.preview', 'dist');
const pastaFotos = path.join(raiz, 'bench', 'fotos');
const { casos } = JSON.parse(fs.readFileSync(path.join(raiz, 'bench', 'casos.json'), 'utf8'));

function args() {
  const a = process.argv.slice(2);
  const o = { posicionais: [], roll: null, saida: path.join(raiz, '.preview', 'prints'), rapido: false, todos: false };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--roll') o.roll = Number(a[++i]);
    else if (a[i] === '--saida') o.saida = path.resolve(a[++i]);
    else if (a[i] === '--rapido') o.rapido = true;
    else if (a[i] === '--todos') o.todos = true;
    else if (a[i] === '-h' || a[i] === '--help') {
      console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]);
      process.exit(0);
    } else o.posicionais.push(a[i]);
  }
  return o;
}

function fotoPadrao(id) {
  for (const ext of ['jpg', 'jpeg', 'png', 'webp', 'JPG', 'JPEG', 'PNG']) {
    const p = path.join(pastaFotos, `${id}.${ext}`);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function exportar(rapido) {
  if (rapido && fs.existsSync(path.join(dist, 'index.html'))) return;
  console.log('exportando o app para a web (uns 30 s)…');
  fs.rmSync(dist, { recursive: true, force: true });
  execSync(`npx expo export --platform web --output-dir "${dist}"`, {
    cwd: raiz,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, CI: '1' },
  });
}

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function servir() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let arq = path.join(dist, p);
    if (!arq.startsWith(dist) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) arq = path.join(dist, 'index.html');
    res.writeHead(200, { 'content-type': TIPOS[path.extname(arq).toLowerCase()] ?? 'application/octet-stream' });
    fs.createReadStream(arq).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

async function printsDoCaso(browser, base, caso, foto, o) {
  const ext = path.extname(foto).toLowerCase();
  fs.mkdirSync(path.join(dist, 'fotos'), { recursive: true });
  const nome = `fotos/${caso.id}${ext}`;
  fs.copyFileSync(foto, path.join(dist, nome));

  const roll = o.roll ?? caso.cena.roll ?? 0;
  const q = new URLSearchParams({ caso: caso.id, foto: nome });
  if (o.roll != null) q.set('roll', String(o.roll));

  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.goto(`${base}/?${q}`);
  await page.getByText('✦', { exact: true }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(800);
  await page.getByText('✦', { exact: true }).click();
  await page.waitForTimeout(1000);
  const saida = (s) => path.join(o.saida, `${caso.id}-${s}.png`);
  await page.screenshot({ path: saida('1-leitura') });
  await page.waitForTimeout(3200);
  await page.screenshot({ path: saida('2-resultado') });
  const texto = (await page.locator('body').innerText()).split('\n').map((l) => l.trim()).filter(Boolean);
  await ctx.close();

  const feitos = [saida('1-leitura'), saida('2-resultado')];
  // Celular deitado: a tela (em pé) vê a foto girada. Gira o print de volta para a foto ficar em pé.
  const giro = roll < -45 ? -90 : roll > 45 ? 90 : 0;
  if (giro) {
    const c2 = await browser.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2 });
    const p2 = await c2.newPage();
    const b64 = fs.readFileSync(saida('2-resultado')).toString('base64');
    await p2.setContent(
      `<body style="margin:0;background:#000;overflow:hidden"><img src="data:image/png;base64,${b64}"
        style="position:absolute;width:393px;height:852px;left:229.5px;top:-229.5px;transform:rotate(${giro}deg)"></body>`
    );
    await p2.waitForTimeout(200);
    await p2.screenshot({ path: saida('3-deitado') });
    await c2.close();
    feitos.push(saida('3-deitado'));
  }
  return { feitos, texto, erros };
}

async function main() {
  const o = args();
  let lista;
  if (o.todos) {
    lista = casos.map((c) => [c, fotoPadrao(c.id)]).filter(([, f]) => f);
    if (!lista.length) throw new Error('nenhuma foto em bench/fotos/ com o nome de um caso (ex. bench/fotos/leitor.jpg)');
  } else {
    const [id, foto] = o.posicionais;
    if (!id) throw new Error('diga o caso: npm run preview -- <caso> [foto]   (casos: ' + casos.map((c) => c.id).join(', ') + ')');
    const caso = casos.find((c) => c.id === id);
    if (!caso) throw new Error(`caso "${id}" não está em bench/casos.json (casos: ${casos.map((c) => c.id).join(', ')})`);
    const f = foto ? path.resolve(foto) : fotoPadrao(id);
    if (!f || !fs.existsSync(f)) throw new Error(`sem foto para "${id}": passe o caminho ou ponha em bench/fotos/${id}.jpg`);
    if (/\.hei[cf]$/i.test(f)) throw new Error('o navegador não abre HEIC: converta para JPG antes');
    lista = [[caso, f]];
  }

  exportar(o.rapido);
  fs.mkdirSync(o.saida, { recursive: true });
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch {
    throw new Error('falta o Playwright: npm i -D playwright && npx playwright install chromium');
  }
  const srv = await servir();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    for (const [caso, foto] of lista) {
      const r = await printsDoCaso(browser, base, caso, foto, o);
      console.log(`\n${caso.id}: ${caso.descricao}`);
      console.log('  na tela: ' + r.texto.join(' | '));
      for (const f of r.feitos) console.log('  ' + path.relative(process.cwd(), f));
      for (const e of r.erros) console.log('  erro na página: ' + e);
    }
  } finally {
    await browser.close();
    srv.close();
  }
}

main().catch((e) => {
  console.error('preview: ' + e.message);
  process.exit(1);
});
