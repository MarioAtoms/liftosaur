const NUTRITION_PATHS = [
  "app/nutrition",
  "app/nutrition/log",
  "app/nutrition/tag",
  "app/nutrition/recipes",
  "app/nutrition/grocery",
  "app/nutrition/nfc",
  "app/nutrition/today",
  "app/nutrition/repeat-last",
  "app/nutrition/copy-yesterday",
];

function nutritionShortcuts(base, icons) {
  const icon = (icons || []).find((item) => item.sizes === "192x192");
  const src = icon ? (icon.src.startsWith(base) ? icon.src : `${base}${icon.src}`) : undefined;
  const shortcut = (name, query) => ({
    name,
    short_name: name,
    url: `${base}/app/?nutrition=${query}`,
    ...(src ? { icons: [{ src, sizes: "192x192", type: "image/png" }] } : {}),
  });
  return [
    shortcut("Log smoothie", "log&meal=usual-orgain-smoothie"),
    shortcut("Log rice", "log&meal=usual-white-rice"),
    shortcut("Nutrition today", "today"),
    shortcut("Grocery list", "grocery"),
    shortcut("Recipes", "recipes"),
  ];
}

function notFoundPage(base) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Strength and Honor</title>
    <script>
      (function () {
        var prefix = "${base}/app/nutrition/";
        if (location.pathname.indexOf(prefix) === 0) {
          location.replace("${base}/app/#/nutrition/" + location.pathname.slice(prefix.length) + location.search);
        }
      })();
    </script>
  </head>
  <body>
    <p>This page isn't here. <a href="${base}/app/">Open Strength and Honor</a></p>
  </body>
</html>
`;
}

function holdsNutrition(compilation, chunk) {
  for (const module of compilation.chunkGraph.getChunkModulesIterable(chunk)) {
    const inner = module.modules ? [...module.modules] : [];
    if ([module, ...inner].some((item) => (item.resource || "").replace(/\\/g, "/").includes("/src/nutrition/"))) {
      return true;
    }
  }
  return false;
}

// Babel drops webpackChunkName comments, so the chunks are found by the source files in them.
function nutritionChunks(compilation) {
  const files = new Set();
  for (const group of compilation.chunkGroups) {
    if (!group.isInitial() && group.chunks.some((chunk) => holdsNutrition(compilation, chunk))) {
      group.getFiles().forEach((file) => files.add(file));
    }
  }
  return [...files].filter((file) => /\.(js|css)$/.test(file)).sort();
}

// Runs on emit, because copy-webpack-plugin adds app/index.html on that hook.
function nutritionPagesPlugin(base) {
  return {
    apply(compiler) {
      const { sources } = require("webpack");
      compiler.hooks.emit.tap("NutritionPagesPlugin", (compilation) => {
        const app = compilation.assets["app/index.html"];
        const worker = compilation.assets["webpushr-sw.js"];
        const chunks = nutritionChunks(compilation);
        if (app == null || worker == null || chunks.length === 0) {
          throw new Error("The nutrition build needs app/index.html, webpushr-sw.js and at least one chunk");
        }
        for (const path of NUTRITION_PATHS) {
          compilation.emitAsset(`${path}/index.html`, new sources.RawSource(app.source()));
        }
        compilation.emitAsset("404.html", new sources.RawSource(notFoundPage(base)));
        const urls = JSON.stringify(chunks.map((file) => `${base}/${file}`));
        compilation.updateAsset(
          "webpushr-sw.js",
          new sources.ConcatSource(`self.__NUTRITION_CHUNKS__=${urls};\n`, worker)
        );
      });
    },
  };
}

module.exports = { nutritionShortcuts, nutritionPagesPlugin, NUTRITION_PATHS };
