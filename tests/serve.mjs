import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const fixtures = new Map();
for (const name of ['search', 'list', 'dialog']) {
  fixtures.set('/' + name + '.html', await readFile(new URL('../fixtures/' + name + '.html', import.meta.url)));
}
// Only serve the synthetic fixture pages, not the checkout, reports or credentials.
createServer((req, res) => {
  const contents = fixtures.get(req.url.split('?')[0]);
  if (req.url === '/') return res.writeHead(200).end('ready');
  if (!contents) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(contents);
}).listen(Number(process.argv[2]), '127.0.0.1');
