import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

/**
 * Resolve the public website URL used by canonical, Open Graph, sitemap.xml,
 * and robots.txt. Empty means local builds omit absolute-URL metadata.
 */
function resolveSiteUrl(env) {
  const raw =
    env.SITE_URL ||
    process.env.SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    "";

  if (!raw) return "";

  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withProtocol.replace(/\/+$/, "");
}

/**
 * qX Gate is a separate service. The browser SDK is loaded from this origin,
 * and its fetch() calls connect to /api/gate on the same origin.
 * HTTP is accepted only for local development/loopback.
 */
function resolveQxOrigin(rawValue) {
  const raw = String(rawValue || "").trim().replace(/\/+$/, "");

  if (!raw) {
    throw new Error(
      "QX belum dikonfigurasi: isi VITE_QX_GATE_URL pada frontend/.env."
    );
  }

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("VITE_QX_GATE_URL harus berupa URL yang valid.");
  }

  const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
  const isLocalHttp = url.protocol === "http:" && loopbackHosts.has(url.hostname);

  if (
    (url.protocol !== "https:" && !isLocalHttp) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "VITE_QX_GATE_URL harus berupa origin HTTPS; HTTP hanya diizinkan untuk localhost/127.0.0.1. Jangan tambahkan path, query, atau kredensial."
    );
  }

  return url.origin;
}

function seoPlugin(siteUrl, injectCsp, extraConnectOrigins = [], qxOrigins = []) {
  const qxSources = [...new Set(qxOrigins.filter(Boolean))].join(" ");
  const connectExtra = [...new Set([...extraConnectOrigins, ...qxOrigins].filter(Boolean))].join(" ");

  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src 'self'${qxSources ? ` ${qxSources}` : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https://res.cloudinary.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    `connect-src 'self' https://res.cloudinary.com https://api.cloudinary.com https://vitals.vercel-insights.com https://va.vercel-scripts.com${connectExtra ? ` ${connectExtra}` : ""}`,
    "upgrade-insecure-requests",
  ].join("; ");

  return {
    name: "aldanicelluler-seo",
    transformIndexHtml(html) {
      const absolute = (path) => (siteUrl ? `${siteUrl}${path}` : path);

      let out = html
        .replaceAll("__SITE_URL__/", siteUrl ? `${siteUrl}/` : "/")
        .replaceAll(
          "__CANONICAL_TAG__",
          siteUrl ? `<link rel="canonical" href="${absolute("/")}" />` : ""
        )
        .replaceAll(
          "__OG_URL_TAG__",
          siteUrl
            ? `<meta property="og:url" content="${absolute("/")}" />`
            : ""
        );

      if (injectCsp) {
        out = out.replace(
          "</head>",
          `<meta http-equiv="Content-Security-Policy" content="${csp}" />\n  </head>`
        );
      }

      return out;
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

      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: robots,
      });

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

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const siteUrl = resolveSiteUrl(env);

  const qxGateUrl = (env.VITE_QX_GATE_URL || process.env.VITE_QX_GATE_URL || "").trim();
  const qxSiteKey = (env.VITE_QX_SITE_KEY || process.env.VITE_QX_SITE_KEY || "").trim();

  const qxOrigins = [];
  if (qxGateUrl && qxSiteKey) {
    qxOrigins.push(resolveQxOrigin(qxGateUrl));
  } else {
    console.warn("[VITE] VITE_QX_GATE_URL / VITE_QX_SITE_KEY belum diisi; build dilanjutkan tanpa qX Gate.");
  }

  return {
    base: "/",
    plugins: [
      react({
        babel: {
          plugins: ["babel-plugin-react-compiler"],
        },
      }),
      // Permit qX SDK loading and qX Gate API requests in the production CSP.
      (() => {
        const apiRaw = (env.VITE_API_URL || process.env.VITE_API_URL || "").trim();
        const extraConnect = [];
        if (/^https?:\/\//i.test(apiRaw)) {
          try { extraConnect.push(new URL(apiRaw).origin); } catch {}
        }
        return seoPlugin(siteUrl, command === "build", extraConnect, qxOrigins);
      })(),
    ],
    server: {
      proxy: {
        // Keep the existing storefront backend proxy unchanged.
        "/api": {
          target: "http://localhost:5000",
          changeOrigin: true,
        },
      },
    },
  };
});
