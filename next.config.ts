import type { NextConfig } from "next";

const pages = process.env.NEXT_PUBLIC_PAGES === "true";
const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  ...(pages ? {
    output: "export",
    basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
    // No Pages são exportados apenas os componentes .tsx. As rotas POST
    // em app/api/**/route.ts continuam restritas à versão com servidor.
    pageExtensions: ["tsx"],
    images: { unoptimized: true },
  } : {
    outputFileTracingIncludes: {
      "/": ["./public/locais-osm.json.gz"],
      "/api/search": ["./data/ruas.json.gz", "./public/locais-osm.json.gz"],
      "/api/suggestions": ["./public/locais-osm.json.gz"],
    },
  }),
};
export default config;
