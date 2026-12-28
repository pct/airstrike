// bun run build.ts：打包成單一 index.html（沒有外部資源，可直接用 file:// 開），並產出可以直接上傳的 dist/。
//   dist/index.html、dist/_headers（內容安全政策的雜湊跟著這一版重算）、dist/404.html、dist/og.jpg（分享預覽圖），就這四個檔。
//   上線時：主機要照送 _headers，並關掉會改寫 HTML 或插入程式的功能（政策只認這一版程式的雜湊，被改就打不開）。
//   上線後用 curl -I 看正式網址有沒有 Content-Security-Policy 與 X-Frame-Options，再實際開一次遊戲。
//   根目錄的 index.html 和 dist/index.html 一模一樣。
import { mkdirSync, readdirSync } from "node:fs";
import { makeHeaders } from "./deploy/gen-headers";

const SITE: string = "https://airstrike.1tron.ai/";   // 官方網址，例如 https://example.tw/；決定後填這裡，片尾就會顯示。空的就不顯示

const dir = import.meta.dir, MARK = "@@VERSION@@";
const license = (await Bun.file(`${dir}/node_modules/three/LICENSE`).text()).trim();
if (!license.includes("three.js authors") || license.includes("--")) throw new Error("three.js 授權檔和預期不同，請先看過");
// 遊戲本身的授權：下載回去的單一檔案也要看得到
const REPO = "https://github.com/pct/airstrike", mine = (await Bun.file(`${dir}/LICENSE`).text()).trim();
if (!mine.startsWith("MIT License") || mine.includes("--")) throw new Error("LICENSE 和預期不同，請先看過");
const r = await Bun.build({ entrypoints: [`${dir}/src/main.js`], target: "browser", minify: true, plugins: [{ name: "art", setup(p) { p.onLoad({ filter: /\.webp$/ }, async ({ path }) => ({ loader: "js", contents: `export default ${JSON.stringify("data:image/webp;base64," + Buffer.from(await Bun.file(path).arrayBuffer()).toString("base64"))}` })); } }], define: { __VERSION__: JSON.stringify(MARK), __SITE__: JSON.stringify(SITE), __REPO__: JSON.stringify(REPO), __LICENSE__: JSON.stringify(`空襲過後\n\n${mine}\n\nthree.js\n\n${license}`) } });
if (!r.success) { console.error(r.logs); process.exit(1); }
const js = (await r.outputs[0].text()).replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");
const css = (await Bun.file(`${dir}/src/ui.css`).text()).replace(/\/\*[\s\S]*?\*\//g, "").replace(/<\/(style)/gi, "<\\/$1");
// 分享到社群時的預覽。預覽圖一定要是獨立檔案、完整網址，平台讀不到包在 HTML 裡的圖；遊戲本身不會載入它
const TALK = "電話打不通的時候，一家人要在哪裡碰面？打開網頁就能玩的紙模型小鎮故事。假想的情境，不是預測。";
const share = `
<link rel="canonical" href="${SITE}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="空襲過後">
<meta property="og:locale" content="zh_TW">
<meta property="og:url" content="${SITE}">
<meta property="og:title" content="空襲過後">
<meta property="og:description" content="${TALK}">
<meta property="og:image" content="${SITE}og.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="黃昏的紙模型小鎮街口，國中姊姊和弟弟並肩往家的方向走">
<meta name="twitter:card" content="summary_large_image">`;
const page = `<!doctype html>
<!--
《空襲過後》以 MIT 授權公開，可以自由修改、散布，請保留這段聲明。
原始碼：${REPO}

${mine}

本作使用 three.js，授權如下。

${license}
-->
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#264a62">
<meta name="format-detection" content="telephone=no">
<meta name="description" content="在紙模型小鎮裡，和家人、鄰居一起過日子。假想的故事，不是預測。">
<title>空襲過後</title>${SITE && share}
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23264a62'/%3E%3Cpath d='M5 16 16 6l11 10v11H5Z' fill='%23fbf4e3'/%3E%3Cpath d='M16 6l11 10v11H16Z' fill='%23e0cfa8'/%3E%3C/svg%3E">
<style>
html,body{margin:0;height:100%;background:#264a62;touch-action:pan-y;overflow:hidden;overscroll-behavior:none;position:fixed;inset:0;width:100%}
#view{position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;outline:none}
.nogl{position:fixed;inset:0;z-index:20;display:grid;place-items:center;padding:24px;background:#264a62;color:#22323b;font:500 18px/1.7 "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif}
.nogl div{max-width:420px;background:#fbf4e3;border-radius:8px;padding:24px 26px;box-shadow:0 4px 0 #cfb98d}.nogl h1{margin:0 0 8px;font-size:24px}.nogl p{margin:6px 0;text-wrap:balance}
.nogl button{display:block;width:100%;min-height:54px;margin:18px 0 4px;padding:11px 22px 12px;border:0;border-radius:8px;background:#ffd98c;color:#22323b;box-shadow:0 4px 0 #c08a2e;font:700 19px/1.4 "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;cursor:pointer;touch-action:manipulation}.nogl button:focus-visible{outline:3px solid #e8a83a;outline-offset:3px}
${css}
</style>
</head>
<body>
<canvas id="view"></canvas>
<div id="ui"></div>
<noscript><div class="nogl"><div><h1>需要開啟 JavaScript</h1><p>請在瀏覽器設定裡允許這個頁面執行程式，再重新整理。</p></div></div></noscript>
<script type="module">${js}</script>
</body>
</html>`;

// 版本：台灣日期加序號。內容沒變就沿用上一次的，同一份原始碼打包兩次會得到一樣的檔案
const book = Bun.file(`${dir}/deploy/version.json`), was = (await book.exists()) ? await book.json() : {};
const hash = new Bun.CryptoHasher("sha256").update(page).digest("hex"), date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date()).replaceAll("-", ".");
const now = was.hash === hash ? was : { date, n: was.date === date ? was.n + 1 : 1, hash };
if (now !== was) await Bun.write(`${dir}/deploy/version.json`, JSON.stringify(now, null, 2) + "\n");
const version = `${now.date}-${now.n}`;
if (page.split(MARK).length !== 2) throw new Error("版本記號應該剛好出現一次");
const html = page.replace(MARK, version);

const out = `${dir}/dist`, files: Record<string, string | Uint8Array> = { "index.html": html, "_headers": makeHeaders(html), "404.html": await Bun.file(`${dir}/deploy/404.html`).text(), "og.jpg": await Bun.file(`${dir}/deploy/og.jpg`).bytes() };
mkdirSync(out, { recursive: true });
for (const [name, text] of Object.entries(files)) {
  const leak = typeof text === "string" && /\/Users\/|\/tmp\/|node_modules|localhost|127\.0\.0\.1|sourceMappingURL/.exec(text);
  if (leak) throw new Error(`${name} 含有不該公開的字串：${leak[0]}`);
  await Bun.write(`${out}/${name}`, text);
}
await Bun.write(`${dir}/index.html`, html);
if (readdirSync(out).sort().join() !== Object.keys(files).sort().join()) throw new Error("dist 裡有不該發佈的檔案，請先移走：" + readdirSync(out).join("、"));
console.log(`版本 ${version}　index.html ${(html.length / 1024).toFixed(0)} KB　dist：${readdirSync(out).join("、")}`);
