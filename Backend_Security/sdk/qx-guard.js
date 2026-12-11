(() => {
  const scriptEl = document.currentScript;
  if (!scriptEl) return;

  const GATE_BASE = new URL(scriptEl.src).origin;
  const SITE_KEY = scriptEl.getAttribute("data-site-key") || "";
  if (!SITE_KEY) { console.error("qX: data-site-key is required"); return; }
  const PROTECTED_PATHS = (scriptEl.getAttribute("data-protect") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  // Telemetri pasif anti-bot
  const telemetry = {
    webdriver: Boolean(navigator.webdriver),
    pointerMoves: 0,
    loadedAt: Date.now(),
  };
  window.addEventListener("pointermove", () => { telemetry.pointerMoves += 1; }, { passive: true });

  function isProtectedUrl(urlStr) {
    try {
      const u = new URL(urlStr, window.location.origin);
      return u.origin === window.location.origin && PROTECTED_PATHS.some((p) => p.startsWith("/") && (u.pathname === p || u.pathname.startsWith(`${p}/`)));
    } catch {
      return false;
    }
  }

  async function gateCall(endpoint, body, gateToken = null) {
    const headers = {
      "Content-Type": "application/json",
      "X-QX-Site-Key": SITE_KEY,
    };
    if (gateToken) headers["X-QX-Gate-Token"] = gateToken;

    const res = await originalFetch(`${GATE_BASE}/api/gate${endpoint}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.error?.message || "Diblokir oleh qX Security Gate.");
      err.code = data?.error?.code;
      err.data = data;
      throw err;
    }
    return data;
  }

  // Closed Shadow DOM isolates styles; it is NOT a security boundary against browser automation.
  function getChallengeHeading(targetPath) {
    if (targetPath === "/api/auth/login") return "Verifikasi Login Admin";
    if (targetPath === "/api/auth/change-password") return "Verifikasi Ubah Password";
    if (targetPath === "/api/reviews") return "Verifikasi Pengiriman Ulasan";
    if (targetPath === "/api/orders/prepare") return "Verifikasi Sebelum Memesan";
    return "Verifikasi Keamanan";
  }

  function openGateModal(initialStep, targetPath = "") {
    return new Promise((resolve, reject) => {
      const host = document.createElement("div");
      host.style.cssText = "position:fixed;inset:0;z-index:2147483647;";
      const shadow = host.attachShadow({ mode: "closed" });

      const style = document.createElement("style");
      style.textContent = `
        .backdrop { position:fixed; inset:0; padding:18px; background:rgba(12,28,48,0.62); display:flex; align-items:center; justify-content:center; font-family:system-ui,sans-serif; }
        .card { background:#fbfdff; color:#172f49; border:1px solid #cfdae7; border-radius:20px; padding:24px; width:100%; max-width:410px; box-shadow:0 24px 70px rgba(5,20,38,0.34); }
        h3 { margin:0 0 8px; font-size:18px; letter-spacing:-0.02em; }
        p { margin:0 0 16px; font-size:13px; line-height:1.55; color:#5d7187; }
        .letters { display:grid; grid-template-columns:repeat(4, minmax(48px, 1fr)); gap:9px; justify-content:center; max-width:286px; margin:18px auto 14px; }
        .tile { position:relative; width:100%; height:58px; padding:0; border:1px solid #c3d1df; border-radius:12px; background:linear-gradient(155deg,#f4f8fc 0%,#e7eef6 100%); color:#102f4b; cursor:pointer; display:flex; align-items:center; justify-content:center; user-select:none; -webkit-tap-highlight-color:transparent; box-shadow:inset 0 1px 0 rgba(255,255,255,.92),0 2px 5px rgba(18,47,75,.07); transition:border-color .14s ease,background .14s ease,box-shadow .14s ease; }
        .tile:hover { border-color:#7d9cb8; background:linear-gradient(155deg,#edf4fa 0%,#dce8f3 100%); }
        .tile:active { box-shadow:inset 0 2px 5px rgba(18,47,75,.13); }
        .glyph { position:relative; display:inline-block; font-size:29px; line-height:1; font-weight:800; color:#173b5b; transform-origin:center; font-variant-ligatures:none; font-feature-settings:"liga" 0; text-rendering:geometricPrecision; will-change:transform; pointer-events:none; }
         /* Penanda mikro ikut berputar bersama glyph: membedakan atas/bawah pada huruf simetris 180 derajat. */
         .glyph::after { content:""; position:absolute; width:3px; height:3px; top:-5px; right:-5px; border-radius:50%; background:#d97706; box-shadow:0 0 0 1px rgba(255,255,255,.85); }
        .glyph-a { font-family:"Trebuchet MS",Arial,sans-serif; font-weight:800; }
        .glyph-b { font-family:Arial,"Helvetica Neue",sans-serif; font-weight:900; letter-spacing:-.055em; }
        .glyph-c { font-family:Verdana,Geneva,sans-serif; font-weight:700; }
        .tile:focus-visible, button:focus-visible { outline:3px solid #6fa6ce; outline-offset:3px; }
        input { width:100%; box-sizing:border-box; padding:10px; margin-bottom:10px; border-radius:9px; border:1px solid #d2e0eb; background:#f7fafc; color:#193b5a; }
        .actions { display:flex; justify-content:flex-end; gap:8px; margin-top:12px; }
        button { padding:9px 16px; border-radius:10px; border:0; cursor:pointer; font:600 13px system-ui,sans-serif; }
        .btn-primary { background:#176b91; color:#fff; }
        .btn-primary:hover { background:#125b7b; }
        .btn-cancel { background:#eaf0f5; color:#496176; }
        .err { color:#b44643; font-size:12px; min-height:18px; margin-top:6px; }
        @media (max-width:420px) { .card { padding:20px 16px; } .letters { gap:8px; max-width:260px; } .tile { height:54px; } }
        @media (prefers-reduced-motion:reduce) { .tile { transition:none; } }
      `;

      const container = document.createElement("div");
      container.className = "backdrop";
      shadow.append(style, container);
      document.body.appendChild(host);

      const cleanup = () => host.remove();

      function renderStep(step) {
        if (step.status === "ALLOW" && step.passport) {
          cleanup();
          return resolve(step.passport);
        }

        if (step.stage === "bot_challenge") {
          const { word, rotations } = step.challenge;
          const taps = rotations.map(() => 0);

          container.innerHTML = `
            <div class="card">
              <h3>${getChallengeHeading(targetPath)}</h3>
              <p>Putar setiap karakter sampai orientasinya tegak. Bentuk huruf dibuat bervariasi; perhatikan arah atas dan bawahnya.</p>
              <div class="letters" id="letters" aria-label="Karakter CAPTCHA yang dapat diputar"></div>
              <div class="err" id="err"></div>
              <div class="actions">
                <button class="btn-cancel" id="cancel">Batal</button>
                <button class="btn-primary" id="submit">Verifikasi</button>
              </div>
            </div>
          `;

          const lettersEl = container.querySelector("#letters");
          word.split("").forEach((ch, idx) => {
            const tile = document.createElement("button");
            tile.className = "tile";
            tile.type = "button";
            const glyph = document.createElement("span");
            const glyphVariants = ["glyph-a", "glyph-b", "glyph-c"];
            glyph.className = `glyph ${glyphVariants[(idx + ch.charCodeAt(0)) % glyphVariants.length]}`;
            glyph.textContent = ch.toUpperCase();
            tile.appendChild(glyph);
            tile.setAttribute("aria-label", `Putar huruf ${ch}, posisi ${idx + 1}`);
            const updateRot = () => {
              const deg = (rotations[idx] + taps[idx] * 90) % 360;
              glyph.style.transform = `rotate(${deg}deg)`;
            };
            updateRot();
            tile.onclick = () => {
              taps[idx] += 1;
              updateRot();
              tile.setAttribute("aria-label", `Putar huruf ${ch}, posisi ${idx + 1}, ${taps[idx]} kali`);
            };
            lettersEl.appendChild(tile);
          });

          container.querySelector("#cancel").onclick = () => {
            cleanup();
            reject(new Error("Verifikasi keamanan dibatalkan pengguna."));
          };

          container.querySelector("#submit").onclick = async () => {
            try {
              const next = await gateCall("/verify-challenge", { taps }, step.gateToken);
              renderStep(next);
            } catch (e) {
              container.querySelector("#err").textContent = e.message;
            }
          };
          return;
        }

        if (step.stage === "stepup_2fa") {
          container.innerHTML = `
            <div class="card">
              <h3>Verifikasi 2FA Diperlukan</h3>
              <p>Masukkan username akun qX terdaftar dan kode keamanan dari toko.</p>
              <input id="u" placeholder="Username" autocomplete="username" />
              <input id="c" type="password" placeholder="Kode Keamanan / 2FA" />
              <div class="err" id="err"></div>
              <div class="actions">
                <button class="btn-cancel" id="cancel">Batal</button>
                <button class="btn-primary" id="submit">Konfirmasi</button>
              </div>
            </div>
          `;

          container.querySelector("#cancel").onclick = () => {
            cleanup();
            reject(new Error("Verifikasi 2FA dibatalkan."));
          };

          container.querySelector("#submit").onclick = async () => {
            const username = container.querySelector("#u").value;
            const securityCode = container.querySelector("#c").value;
            try {
              const next = await gateCall("/verify-2fa", { username, securityCode }, step.gateToken);
              renderStep(next);
            } catch (e) {
              container.querySelector("#err").textContent = e.message;
            }
          };
        }
      }

      renderStep(initialStep);
    });
  }

  async function acquirePassport(targetPath, method, payloadSample) {
    const step = await gateCall("/preflight", {
      targetPath,
      method,
      payloadSample,
      telemetry: {
        webdriver: telemetry.webdriver,
        pointerMoves: telemetry.pointerMoves,
        timeOnPageMs: Date.now() - telemetry.loadedAt,
      },
    });
    if (step.status === "ALLOW") return step.passport;
    return openGateModal(step, targetPath);
  }

  // Intercept window.fetch secara otomatis untuk endpoint yang diproteksi
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = typeof input === "string" || input instanceof URL ? String(input) : input.url;
    const method = (init.method || (input instanceof Request && input.method) || "GET").toUpperCase();
    const u = new URL(url, window.location.href);

    if (isProtectedUrl(url) && !u.pathname.startsWith("/api/gate/")) {
      // Fail closed on unsupported protected requests: never silently skip security.
      const body = init.body === undefined && input instanceof Request
        ? await input.clone().text() : init.body;
      let sample = null;
      if (body !== undefined && body !== null && body !== "") {
        if (typeof body !== "string") throw new Error("qX protected endpoints require JSON request bodies");
        try { sample = JSON.parse(body); }
        catch { throw new Error("qX protected endpoints require valid JSON request bodies"); }
      }
      if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) {
        throw new Error("qX does not support this HTTP method");
      }
      const passport = await acquirePassport(u.pathname, method, sample);

      const headers = new Headers(init.headers || (typeof input !== "string" ? input.headers : undefined));
      headers.set("X-QX-Passport", passport);
      return originalFetch(input, { ...init, headers });
    }

    return originalFetch(input, init);
  };
})();
