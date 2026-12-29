#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
DIST_DIR="$PROJECT_DIR/dist"
WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
export PROJECT_DIR PORT DIST_DIR WEB_DIR

/usr/bin/time -p bash -n "$PROJECT_DIR/start.sh"
/usr/bin/time -p test -s "$PROJECT_DIR/public/index.html"

# This project has no npm dependencies to install; Three.js is loaded by the
# game from its browser CDN. Build the deployable static site inside PROJECT_DIR.
/usr/bin/time -p mkdir -p "$DIST_DIR"
/usr/bin/time -p cp -a "$PROJECT_DIR/public/." "$DIST_DIR/"
/usr/bin/time -p mkdir -p "$WEB_DIR"
/usr/bin/time -p node -e 'const fs=require("node:fs");const path=require("node:path");const file=path.join(process.env.WEB_DIR,"deployment-output.json");const data={project:process.env.PROJECT_DIR,directory:process.env.DIST_DIR};fs.writeFileSync(file,JSON.stringify(data)+"\n");'

# Keep the static preview server in the foreground for the controller's tmux session.
/usr/bin/time -p node --input-type=module <<'NODE'
import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { extname, resolve, join } from 'node:path';
const root = resolve(process.env.DIST_DIR);
const mime = { '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.ico':'image/x-icon' };
const server = createServer((req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const filePath = resolve(root, `.${pathname}`);
    if (filePath !== root && !filePath.startsWith(root + '/')) { res.writeHead(403); res.end('Forbidden'); return; }
    const file = statSync(filePath).isDirectory() ? join(filePath, 'index.html') : filePath;
    const body = readFileSync(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
});
server.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log(`Nyelip Simulator served from ${root} on port ${process.env.PORT || 3000}`));
NODE
