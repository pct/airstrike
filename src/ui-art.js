// 標題、章節卡、片尾的圖：都是在遊戲自己的小鎮裡拍的（tools/art.ts），打包時變成 data: 網址
import p0 from './art/p0.webp'; import d1 from './art/d1.webp'; import d1e from './art/d1e.webp'; import d2 from './art/d2.webp'; import d2a from './art/d2a.webp'; import d2n from './art/d2n.webp';
import d3 from './art/d3.webp'; import d3n from './art/d3n.webp'; import d4 from './art/d4.webp'; import d4q from './art/d4q.webp'; import d5 from './art/d5.webp'; import d5n from './art/d5n.webp';
import d6 from './art/d6.webp'; import d6g from './art/d6g.webp'; import d7 from './art/d7.webp'; import d7n from './art/d7n.webp'; import end from './art/end.webp'; import wide from './art/title.webp'; import tall from './art/titleTall.webp';
const ART = { p0, d1, d1e, d2, d2a, d2n, d3, d3n, d4, d4q, d5, d5n, d6, d6g, d7, d7n, end };
const img = (src) => `<img alt="" decoding="async" draggable="false" src="${src}">`;
export const chapterArt = (id) => img(ART[id] || ART.p0);
export const titleArt = () => `<picture><source media="(max-aspect-ratio: 1/1)" srcset="${tall}">${img(wide)}</picture>`;
