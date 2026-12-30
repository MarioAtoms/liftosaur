const fs = require("fs");
const http = require("http");
const path = require("path");

const root = path.resolve(__dirname, "..", "dist");
const base = process.env.PAGES_BASE || "/liftosaur";
const port = Number(process.env.PORT || 4173);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

function send(response, status, file) {
  response.writeHead(status, {
    "content-type": TYPES[path.extname(file)] || "application/octet-stream",
    "cache-control": "no-store",
  });
  fs.createReadStream(file).pipe(response);
}

// Answers like GitHub Pages: folders redirect to a trailing slash, and unknown paths get 404.html.
http
  .createServer((request, response) => {
    const url = new URL(request.url, `http://localhost:${port}`);
    const pathname = decodeURIComponent(url.pathname);
    const file = path.join(root, pathname.slice(base.length));
    const inside = pathname.startsWith(`${base}/`) && (file === root || file.startsWith(root + path.sep));
    const stat = inside && fs.existsSync(file) ? fs.statSync(file) : undefined;
    if (stat && stat.isDirectory() && !pathname.endsWith("/")) {
      response.writeHead(301, { location: `${url.pathname}/${url.search}` });
      response.end();
      return;
    }
    const target = stat && stat.isDirectory() ? path.join(file, "index.html") : file;
    if (stat && fs.existsSync(target)) {
      send(response, 200, target);
    } else {
      send(response, 404, path.join(root, "404.html"));
    }
  })
  .listen(port, () => console.log(`Serving dist at http://localhost:${port}${base}/app/`));
