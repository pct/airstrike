# 空襲過後

打開網頁就能玩的紙模型小鎮故事。國中姊姊帶著弟弟，在空襲之後，和家人、鄰居一起過七天。

線上玩：<https://airstrike.1tron.ai>

**這是假想的故事，不是預測，也不是官方教材。** 官方說法取自國防部[《臺灣全民安全指引》](https://prepare.mnd.gov.tw/)。配售站流程、水瓶燈、青蛙路標、號碼紙等是故事情節。內容尚未經民防專業審稿，發現錯誤請告訴我們：第幾天、哪一段、正確做法與出處。

## 打包

需要 [bun](https://bun.sh)。

```sh
bun install
bun build.ts      # 產出 index.html（可直接打開玩）與 dist/（可直接上傳）
```

改作後要公開，請先改掉 `build.ts` 的 `SITE` 和 `REPO`、`wrangler.jsonc` 的網域，以及 `src/promo.js` 的片尾介紹。

## 檔案

| 位置 | 內容 |
|---|---|
| `src/story.js`、`src/story2.js` | 劇情、對白、選擇 |
| `src/world.js`、`src/actors.js`、`src/crowd.js` | 小鎮、人物、路人 |
| `src/ui.js`、`src/ui.css` | 介面 |
| `src/score.js`、`src/audio.js` | 配樂與音效（程式即時合成，沒有音檔） |
| `src/art/` | 章節插畫，由 `tools/art.ts` 在遊戲場景裡拍成 |

## 第三方

- [three.js](https://threejs.org)，MIT 授權，全文會打包進成品

## 授權

[MIT](LICENSE)。可以自由使用、修改、散布，請保留授權聲明。
