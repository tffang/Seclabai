const http = require('http');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..', 'dist');
const port = Number.parseInt(process.env.PORT || '3001', 10);

if (!fs.existsSync(rootDir)) {
  console.error(`[serve-dist] dist directory not found: ${rootDir}`);
  console.error('[serve-dist] run `npm run build` first.');
  process.exit(1);
}

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

function sendFile(filePath, res) {
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Server Error');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = mimeTypes[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const requestPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const safePath = path.normalize(requestPath).replace(/^([.][.][\\/])+/, '');
  let targetPath = path.join(rootDir, safePath);

  if (requestPath === '/' || requestPath === '') {
    targetPath = path.join(rootDir, 'index.html');
  }

  fs.stat(targetPath, (err, stats) => {
    if (!err && stats.isFile()) {
      sendFile(targetPath, res);
      return;
    }

    // SPA fallback for history mode.
    sendFile(path.join(rootDir, 'index.html'), res);
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`[serve-dist] running at http://localhost:${port}`);
});

