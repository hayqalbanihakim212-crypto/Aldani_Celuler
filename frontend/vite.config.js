import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

/**
 * Alamat publik situs dipakai untuk canonical, Open Graph, sitemap.xml dan robots.txt.
 * Urutan: SITE_URL (domain sendiri) → VERCEL_PROJECT_PRODUCTION_URL (otomatis dari Vercel).
 * Jika keduanya kosong (mis. build lokal), tag yang butuh alamat absolut dilewati.
 */
function resolveSiteUrl(env) {
  const raw = env.SITE_URL || process.env.SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || "";
  if (!raw) return "";
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withProtocol.replace(/\/+$/, "");
}

function seoPlugin(siteUrl) {
  return {
    name: "aldanicelluler-seo",
    transformIndexHtml(html) {
      const absolute = (path) => (siteUrl ? `${siteUrl}${path}` : path);
      return html
        .replaceAll("__SITE_URL__/", siteUrl ? `${siteUrl}/` : "/")
        .replaceAll("__CANONICAL_TAG__", siteUrl ? `<link rel="canonical" href="${absolute("/")}" />` : "")
        .replaceAll("__OG_URL_TAG__", siteUrl ? `<meta property="og:url" content="${absolute("/")}" />` : "");
    },
    generateBundle() {
      const robots = [
        "User-agent: *",
        "Allow: /",
        "Disallow: /admin",
        "Disallow: /api/",
        ...(siteUrl ? [`Sitemap: ${siteUrl}/sitemap.xml`] : []),
        "",
      ].join("\n");
      this.emitFile({ type: "asset", fileName: "robots.txt", source: robots });
      if (siteUrl) {
        this.emitFile({
          type: "asset",
          fileName: "sitemap.xml",
          source: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${siteUrl}/</loc>
    <priority>1.0</priority>
    <changefreq>weekly</changefreq>
  </url>
</urlset>
`,
        });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const siteUrl = resolveSiteUrl(env);
  return {
    base: "/",
    plugins: [
      react({
        babel: {
          plugins: ["babel-plugin-react-compiler"],
        },
      }),
      seoPlugin(siteUrl),
    ],
    server: {
      proxy: {
        "/api": {
          target: "http://localhost:5000",
          changeOrigin: true,
        },
      },
    },
  };
});
