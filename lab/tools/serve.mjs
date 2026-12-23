// Opens the lab on this computer: node lab/tools/serve.mjs [port]   (Node 18+, nothing to install)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const LAB = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..'), port = Number(process.argv[2] ?? 8123);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary' };
http.createServer((q, r) => {
  const p = path.join(LAB, decodeURIComponent(new URL(q.url, 'http://x').pathname)), f = p.endsWith(path.sep) ? p + 'index.html' : p;
  if (!f.startsWith(LAB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('not found'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
}).listen(port, '127.0.0.1', () => console.log(`資產實驗室：http://localhost:${port}/　（Ctrl+C 結束）`));
