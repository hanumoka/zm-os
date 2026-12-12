import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const apps = fileURLToPath(new URL("../apps/", import.meta.url));
const fromClient = createRequire(join(apps, "client-web/package.json"));
const { preview } = await import(pathToFileURL(fromClient.resolve("vite")).href);

// Start three real build outputs without a database or a running product API.
async function start(t, app, proxy = {}) {
  const root = join(apps, app);
  const server = await preview({
    root, configFile: join(root, "vite.config.ts"), logLevel: "error",
    preview: { host: "127.0.0.1", port: 0, strictPort: true, proxy },
  });
  t.after(() => new Promise(resolve => {
    server.httpServer.close(resolve);
    server.httpServer.closeAllConnections();
  }));
  return "http://127.0.0.1:" + server.httpServer.address().port;
}

async function entry(origin, path, base) {
  const res = await fetch(origin + path, { redirect: "error" });
  assert.equal(res.status, 200, path);
  const html = await res.text();
  const script = html.match(/<script[^>]+src="([^"]+)"/)?.[1];
  assert.ok(script?.startsWith(base + "assets/"), path);
  const bundle = await fetch(origin + script);
  assert.equal(bundle.status, 200);
  assert.match(bundle.headers.get("content-type"), /javascript/);
  const icon = await fetch(origin + base + "showcase/mark.png");
  assert.match(icon.headers.get("content-type"), /image\/png/);
  return script;
}

test("세 웹은 독립 빌드 파일을 제공하고 같은 주소에서 각자의 경로를 처리한다", async t => {
  const admin = await start(t, "admin-web");
  const docs = await start(t, "dev-admin-web");
  const client = await start(t, "client-web", {
    "^/admin(?:[/?]|$)": { target: admin },
    "^/dev-admin(?:[/?]|$)": { target: docs },
  });
  const home = await entry(client, "/preview", "/");
  assert.equal(await entry(client, "/profile", "/"), home);
  assert.equal(await entry(client, "/admin/?preview=members", "/admin/"),
    await entry(admin, "/admin/", "/admin/"));
  assert.equal(await entry(client, "/dev-admin", "/dev-admin/"),
    await entry(docs, "/dev-admin/", "/dev-admin/"));

  const library = client + "/dev-admin/library.json";
  assert.equal((await fetch(library)).status, 403);
  const headers = { "X-ZM-View": "dev-admin" };
  assert.equal((await fetch(library, { headers: { ...headers, Origin: "https://example.com" } })).status, 403);
  const response = await fetch(library, { headers: { ...headers, Origin: client } });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.ok(data.docs.some(d => d.id === "api"));
  assert.ok(data.views.services.some(s => s.path === "apps/dev-admin-web/src/main.tsx"));
});
