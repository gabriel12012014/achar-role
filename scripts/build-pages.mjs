import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const basePath = process.env.PAGES_BASE_PATH ?? "/achar-role";
execFileSync(process.execPath, [require.resolve("next/dist/bin/next"), "build"], {
  stdio: "inherit",
  env: {
    ...process.env,
    NEXT_PUBLIC_PAGES: "true",
    NEXT_PUBLIC_BASE_PATH: basePath,
    GOOGLE_MAPS_API_KEY: "",
    NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY: "",
    NEXT_PUBLIC_GOOGLE_MAP_ID: "",
  },
});

// O arquivo de ruas só é necessário no navegador na versão sem servidor.
copyFileSync("data/ruas.json.gz", "out/ruas.json.gz");
writeFileSync("out/.nojekyll", "");
const notices = [
  "@fontsource-variable/manrope/LICENSE", "@fontsource-variable/plus-jakarta-sans/LICENSE",
  "leaflet/LICENSE", "@googlemaps/js-api-loader/LICENSE", "lucide-react/LICENSE",
  "next/license.md", "react/LICENSE", "react-dom/LICENSE", "scheduler/LICENSE",
].map(file => file + "\n\n" + readFileSync("node_modules/" + file, "utf8"));
writeFileSync("out/THIRD-PARTY-NOTICES.txt", notices.join("\n\n"));
