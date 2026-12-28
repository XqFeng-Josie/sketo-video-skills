// A small local file server (127.0.0.1 only) for the render page and the staged input images.
import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, extname, relative, sep } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

export async function serve(root, inputDir) {
  root = await realpath(root); const input = inputDir ? await realpath(inputDir) : null;
  const server = createServer(async (req, res) => {
    try {
      let part = decodeURIComponent(new URL(req.url, 'http://localhost').pathname), base = root;
      if (part.startsWith('/input/') && input) { base = input; part = part.slice(6); }
      const file = await realpath(resolve(base, '.' + part)), rel = relative(base, file);
      if (!rel || rel === '..' || rel.startsWith('..' + sep) || rel.split(sep).some((p) => p.startsWith('.'))) { res.writeHead(403).end(); return; }
      if (!(await stat(file)).isFile()) { res.writeHead(404).end(); return; }
      res.setHeader('Content-Type', TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      res.end(await readFile(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((ok) => { server.close(ok); server.closeAllConnections(); }) };
}
