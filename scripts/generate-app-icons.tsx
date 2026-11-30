import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { APP_ICONS } from "../src/lib/app-icons";
import { APP_SHORTCUTS } from "../src/lib/app-shortcuts";

// Asset preparation only; never imported by the app/Worker.
const css = readFileSync("src/styles.css", "utf8");
const green = css.match(/--myio-green:\s*([^;]+);/)?.[1]?.trim();
const white = css.match(/--myio-white:\s*([^;]+);/)?.[1]?.trim();
const dark = css.match(/--myio-dark:\s*([^;]+);/)?.[1]?.trim();
if (!green || !white || !dark) throw new Error("Missing brand tokens");
for (const app of APP_SHORTCUTS) {
  const entry = APP_ICONS[app.key];
  if (!entry) throw new Error(`Missing Home symbol: ${app.key}`);
  const [Icon, strokeWidth] = entry;
  for (const model of ["white", "green"]) {
  const base = `/app-icons/${app.key}${model === "green" ? "/green" : ""}`;
  const dir = `public${base}`;
  mkdirSync(dir, { recursive: true });
  const symbol = renderToStaticMarkup(<Icon style={{ strokeWidth }} />)
    .replace(/currentColor/g, model === "green" ? dark : green).replace(/<svg /, '<svg x="96" y="96" width="320" height="320" ');
  writeFileSync(`${dir}/icon.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" fill="${model === "green" ? green : white}"/>${symbol}</svg>`);
  const installId = (app as { installId?: string }).installId ?? app.path;
  writeFileSync(`${dir}/manifest.webmanifest`, JSON.stringify({
    name: `myio ${app.name}`, short_name: app.name, id: installId, start_url: app.path,
    scope: "/", display: "standalone", lang: "pt-BR", background_color: model === "green" ? green : white, theme_color: green,
    icons: [
      { src: `${base}/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${base}/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
  }, null, 2) + "\n");
  }
}
// Chromium rasterizes the exact same SVGs without introducing a media dependency.
execFileSync("python3", ["-c", `
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page()
        for source in Path('public/app-icons').rglob('icon.svg'):
            directory = source.parent
            svg = source.read_text()
            for filename, size in [('favicon.png',64),('apple-touch-icon.png',180),('icon-192.png',192),('icon-512.png',512)]:
                await page.set_viewport_size({'width':size,'height':size})
                await page.set_content('<style>body{margin:0}body>svg{width:100%;height:100%}</style>'+svg)
                await page.locator('body>svg').screenshot(path=str(directory / filename))
        await browser.close()
asyncio.run(main())
`], { stdio: "inherit" });
console.log(`Generated icons and manifests for ${APP_SHORTCUTS.length} apps.`);