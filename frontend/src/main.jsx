import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./Images.css";
import App from "./App.jsx";
import { Analytics } from "@vercel/analytics/react";
import BrandLoader from "./components/BrandLoader.jsx";
import AppErrorBoundary from "./components/AppErrorBoundary.jsx";
import "./GlobalLoading.css";
import { Analytics } from "@vercel/analytics/next";

const isAdmin = window.location.pathname.startsWith("/admin");
if (isAdmin) document.body.classList.add("admin-bg");
const root = createRoot(document.getElementById("root"));

root.render(
  <StrictMode>
    <BrandLoader
      message={isAdmin ? "Memeriksa akses admin…" : "Menyiapkan katalog…"}
    />
  </StrictMode>,
);

const page = isAdmin
  ? import("./pages/admin/AdminApp.jsx")
  : Promise.resolve({ default: App });
page
  .then(({ default: Page }) => {
    root.render(
      <StrictMode>
        <AppErrorBoundary>
          <Page />
          <Analytics />
        </AppErrorBoundary>
      </StrictMode>,
    );
  })
  .catch(() => {
    root.render(
      <AppErrorBoundary>
        <div className="app-fatal-error" role="alert">
          <h1>Halaman gagal dimuat</h1>
          <p>Periksa koneksi lalu coba lagi.</p>
          <button onClick={() => window.location.reload()}>Muat ulang</button>
        </div>
      </AppErrorBoundary>,
    );
  });
