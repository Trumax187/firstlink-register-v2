import { build, context } from "esbuild";
import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";

const production = process.env.NODE_ENV === "production";

const config = {
  entryPoints: ["src/main.jsx"],
  bundle: true,
  minify: production,
  sourcemap: !production,
  outfile: "dist/assets/app.js",
  loader: { ".jsx": "jsx", ".svg": "file" },
  assetNames: "assets/[name]-[hash]",
  define: { "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV || "development") }
};

async function preparePagesOutput() {
  await mkdir("dist", { recursive: true });
  await copyFile("index.html", "dist/index.html");
  await copyFile("logo.jpeg", "dist/logo.jpeg");
  await copyFile("manifest.webmanifest", "dist/manifest.webmanifest");
  await mkdir("dist/icons", { recursive: true });
  for (const icon of ["icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"]) {
    await copyFile("icons/" + icon, "dist/icons/" + icon);
  }
  // A new build ID per build makes installed copies pick up the update.
  const sw = await readFile("sw.js", "utf8");
  await writeFile("dist/sw.js", sw.replace("__BUILD_ID__", process.env.GITHUB_SHA || String(Date.now())));
}

if (process.argv.includes("--watch")) {
  const ctx = await context(config);
  await ctx.rebuild();
  await preparePagesOutput();
  await ctx.watch();
  console.log("FirstLink V2 is watching for changes.");
} else {
  await build(config);
  await preparePagesOutput();
  console.log("FirstLink V2 build complete.");
}