import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { convert } from "./src/converter.js";

const root = fileURLToPath(new URL("./public/", import.meta.url));
const port = Number(process.env.PORT || 3001);
const host = process.env.HOST || "127.0.0.1";
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method === "POST" && url.pathname === "/api/convert") {
      const body = await readBody(req);
      const payload = JSON.parse(body || "{}");
      const output = convert(payload.input || "", {
        direction: payload.direction,
      });
      return send(
        res,
        200,
        JSON.stringify({ output }),
        "application/json; charset=utf-8",
      );
    }
    if (req.method !== "GET")
      return send(res, 405, "Method not allowed", "text/plain; charset=utf-8");
    const requested = url.pathname === "/" ? "/index.html" : url.pathname;
    const path = normalize(join(root, requested));
    if (!path.startsWith(root))
      return send(res, 403, "Forbidden", "text/plain; charset=utf-8");
    const content = await readFile(path);
    return send(
      res,
      200,
      content,
      types[extname(path)] || "application/octet-stream",
    );
  } catch (error) {
    if (error.code === "ENOENT")
      return send(res, 404, "Not found", "text/plain; charset=utf-8");
    return send(res, 500, error.message, "text/plain; charset=utf-8");
  }
});

server.listen(port, host, () =>
  console.log(`Markdown converter running at http://${host}:${port}`),
);

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function send(res, status, body, type) {
  res.writeHead(status, { "content-type": type });
  res.end(body);
}
