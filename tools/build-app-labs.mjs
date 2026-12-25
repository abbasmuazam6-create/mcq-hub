// Packs all virtual labs into ONE file for the Android app, so they work without internet.
// Run after changing anything in public/labs:   node tools/build-app-labs.mjs <app folder>
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), app = process.argv[2] || join(root, "topperhubv1");
const out = await build({
  entryPoints: [join(root, "public/labs/lab.js")], bundle: true, minify: true, format: "iife", target: "es2020", write: false, charset: "utf8",
  // The app saves results itself, so the website's Firebase code stays out.
  plugins: [{ name: "no-firebase", setup(b) { b.onLoad({ filter: /lab-results\.js$/ }, () => ({ contents: "export const saveLabResult = () => {};" })); } }],
});
const js = out.outputFiles[0].text.replaceAll("</script", "<\\/script"), css = readFileSync(join(root, "public/css/lab.css"), "utf8");
const html = readFileSync(join(root, "public/lab.html"), "utf8")
  .replace(/\s*<link rel="(icon|stylesheet)"[^>]*>/g, "").replace(/\s*<noscript>.*<\/noscript>/, "")
  .replace("</head>", () => `<style>${css}</style>\n</head>`)
  .replace(/<script type="module"[^>]*><\/script>/, () => `<!--LAB-APP-->\n<script>${js}</script>`);
if (/(src|href)="(?!#)/.test(html.split("<script>")[0])) throw new Error("the page still needs an outside file");
mkdirSync(join(app, "assets/labs"), { recursive: true });
writeFileSync(join(app, "assets/labs/labs.html"), html);
console.log(`assets/labs/labs.html: ${Math.round(html.length / 1024)} KB`);
