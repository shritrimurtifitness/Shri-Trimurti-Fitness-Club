import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");

const ROUTES_TO_PRERENDER = [
  { url: "/", outFile: "index.html" },
  { url: "/book", outFile: path.join("book", "index.html") },
  { url: "/privacy", outFile: path.join("privacy", "index.html") },
  { url: "/terms", outFile: path.join("terms", "index.html") },
  { url: "/404", outFile: "404.html" },
];

async function main() {
  const templatePath = path.join(distDir, "index.html");
  const template = fs.readFileSync(templatePath, "utf-8");

  const vite = await createServer({
    root: rootDir,
    logLevel: "error",
    server: { middlewareMode: true },
    appType: "custom",
  });

  try {
    const mod = await vite.ssrLoadModule("/src/entry-prerender.tsx");

    for (const route of ROUTES_TO_PRERENDER) {
      const { appHtml, headHtml } = mod.renderPrerenderRoute(route.url);

      let html = template.replace(
        /<!--seo-head-->[\s\S]*?<!--\/seo-head-->/,
        `<!--seo-head-->\n  ${headHtml}\n  <!--/seo-head-->`
      );
      html = html.replace(
        /<div id="root">[\s\S]*?<\/div>/,
        `<div id="root">${appHtml}</div>`
      );

      const targetPath = path.join(distDir, route.outFile);
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, html, "utf-8");
      console.log(`[prerender] wrote ${route.outFile} (${route.url})`);
    }
  } finally {
    await vite.close();
  }
}

main().catch((err) => {
  console.error("[prerender] failed:", err);
  process.exit(1);
});
