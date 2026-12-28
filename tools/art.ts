// bun tools/art.ts [名稱...]：重拍章節卡與標題圖，輸出 src/art/*.webp（build.ts 會包進單一檔案）。需要 magick
import { webkit } from "playwright-core";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
const dir = import.meta.dir, tmp = mkdtempSync("/tmp/minfang-art-"), out = process.env.OUT || `${dir}/../src/art`; mkdirSync(out, { recursive: true });
const b = await Bun.build({ entrypoints: [`${dir}/shots.js`], target: "browser" }); if (!b.success) { console.error(b.logs); process.exit(1); }
await Bun.write(`${tmp}/i.html`, `<meta charset="utf-8"><style>body{margin:0}</style><body><script type="module">${(await b.outputs[0].text()).replace(/<\/(script)/gi, "<\\/$1")}</script>`);
const w = await webkit.launch(), p = await (await w.newContext({ viewport: { width: 2480, height: 1600 } })).newPage(); p.on("pageerror", (e: any) => console.log("錯誤", e.message)); p.on("console", (m: any) => { if (m.type() === "error") console.log(m.text().slice(0, 300)); });
await p.goto(`file://${tmp}/i.html`); await p.waitForFunction("window.ready", null, { timeout: 90000 });
const all = await p.evaluate("window.ready") as string[], want = process.argv.slice(2).length ? process.argv.slice(2) : all;
for (const id of want) {
  const [W, H] = await p.evaluate((i) => (window as any).shoot(i), id) as number[];
  await p.screenshot({ path: `${tmp}/${id}.png`, clip: { x: 0, y: 0, width: W, height: H } });
  Bun.spawnSync(["magick", `${tmp}/${id}.png`, "-crop", `${W}x${H}+0+0`, "+repage", "-resize", /^(title|plan)/.test(id) ? (id === "plan" ? "1860x" : "100%") : "960x480", "-strip", "-quality", "80", "-define", "webp:method=6", `${out}/${id}.webp`]);
  console.log(id, Math.round(Bun.file(`${out}/${id}.webp`).size / 1024) + " KB");
}
await w.close(); rmSync(tmp, { recursive: true });
