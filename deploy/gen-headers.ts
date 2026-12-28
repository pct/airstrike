// build.ts 每次打包都會呼叫，雜湊一定跟著那一版的 index.html。
// 也可以單獨用：bun deploy/gen-headers.ts <index.html> <輸出 _headers>
export function makeHeaders(source: string) {
const html = source.replace(/\r\n?/g, "\n");
const h = (s: string) => `'sha256-${new Bun.CryptoHasher("sha256").update(s).digest("base64")}'`;
const pick = (tag: string) => [...html.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => m[1]);
// 程式字串裡不會有真的 </script>（build.ts 已跳脫），所以第一個結尾標籤就是真的結尾
const js = pick("script"), css = pick("style");
if (js.length !== 1 || css.length !== 1) throw new Error(`script ${js.length} 個、style ${css.length} 個，預期各 1 個`);
// 由 innerHTML 放進去的 style 屬性：標題字、立繪層次、點名燈的先後，還有 QR
const attrs = [...Array.from({ length: 13 }, (_, i) => `--i:${i}`), "stroke:#000000"];
const csp = [
  "default-src 'none'",
  `script-src ${js.map(h).join(" ")}`,
  `style-src 'unsafe-hashes' ${[...css, ...attrs].map(h).join(" ")}`,
  "img-src data:", "connect-src 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join("; ");
const off = "accelerometer ambient-light-sensor bluetooth camera display-capture encrypted-media geolocation gyroscope hid magnetometer microphone midi payment publickey-credentials-get screen-wake-lock serial usb xr-spatial-tracking".split(" ");
// no-transform：不讓 Cloudflare 在頁面裡插統計程式，下載回去的檔案才會乾淨
const text = `/*
  Cache-Control: public, max-age=0, must-revalidate, no-transform
  Content-Security-Policy: ${csp}
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: ${off.map((k) => k + "=()").join(", ")}
  Strict-Transport-Security: max-age=31536000
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Resource-Policy: same-origin
  ! Access-Control-Allow-Origin

/og.jpg
  ! Cross-Origin-Resource-Policy
  Cross-Origin-Resource-Policy: cross-origin
`;
for (const l of text.split("\n")) if (l.length > 2000) throw new Error("超過 Cloudflare 每行 2000 字上限：" + l.length);
return text;
}
if (import.meta.main) {
  const [src, out] = process.argv.slice(2);
  await Bun.write(out, makeHeaders(await Bun.file(src).text()));
}
