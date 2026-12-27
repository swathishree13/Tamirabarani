/* Auth Pages — Clean, Minimal, Bilingual + Google Sign-In */
(function () {
  let gsiPromise = null;
  let gsiInitialized = false;
  let cachedClientId = undefined;

  function loadGsiScript() {
    if (window.google?.accounts?.id) return Promise.resolve();
    if (gsiPromise) return gsiPromise;
    gsiPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => { gsiPromise = null; reject(new Error("Could not load Google Sign-In")); };
      document.head.appendChild(s);
    });
    return gsiPromise;
  }

  async function mountGoogleButton(slot) {
    if (!slot) return;
    try {
      if (cachedClientId === undefined) {
        const cfg = await api("/auth/google/config");
        cachedClientId = cfg.clientId || null;
      }
      if (!cachedClientId) {
        slot.hidden = true;
        const wrap = slot.closest(".google-section");
        if (wrap) wrap.hidden = true;
        return;
      }
      await loadGsiScript();
      const btnTarget = slot.querySelector(".google-btn-target");
      if (!btnTarget || !document.body.contains(btnTarget)) return;
      if (!gsiInitialized) {
        window.google.accounts.id.initialize({
          client_id: cachedClientId,
          callback: (response) => {
            run(async () => {
              const r = await api("/auth/google", { body: { credential: response.credential } });
              App.user = r.user;
              go(App.postAuthRoute || "home");
              App.postAuthRoute = null;
              window.render();
            });
          },
        });
        gsiInitialized = true;
      }
      const avail = Math.floor(slot.getBoundingClientRect().width || slot.parentElement?.getBoundingClientRect().width || 280);
      const btnWidth = Math.min(360, Math.max(200, avail));
      window.google.accounts.id.renderButton(btnTarget, {
        theme: "outline",
        size: "large",
        shape: "pill",
        width: btnWidth,
        text: "continue_with",
        locale: window.getLang() === "ta" ? "ta" : "en",
      });
    } catch {
      const wrap = slot.closest(".google-section");
      if (wrap) wrap.hidden = true;
    }
  }

  function authShell(mode, innerHtml, footHtml) {
    const lang = window.getLang();
    const showGoogle = mode === "login" || mode === "register";
    const el = H(`
      <div class="auth-card">
        <div class="auth-brand">
          <img src="/thamirabarani-guardian-logo.png?v=20261227-v16" alt="">
          <h1>${lang === "ta" ? "தாமிரபரணி காவலன்" : "Thamirabarani Guardian"}</h1>
          <p>${esc(t("authTagline"))}</p>
        </div>
        ${mode !== "forgot" ? `
          <div class="auth-tabs" role="tablist">
            <a href="#login" role="tab" aria-selected="${mode === "login"}" class="${mode === "login" ? "on" : ""}">${esc(t("loginTab"))}</a>
            <a href="#register" role="tab" aria-selected="${mode === "register"}" class="${mode === "register" ? "on" : ""}">${esc(t("registerTab"))}</a>
          </div>` : ""}
        ${innerHtml}
        ${showGoogle ? `
          <div class="google-section">
            <div class="auth-divider"><span>${esc(t("orDivider"))}</span></div>
            <div class="google-btn-wrap"><div class="google-btn-target"></div></div>
          </div>` : ""}
        ${footHtml ? `<div class="auth-foot">${footHtml}</div>` : ""}
      </div>
    `);
    el.querySelectorAll(".pw-toggle").forEach((btn) => {
      btn.onclick = () => {
        const inp = el.querySelector("#" + btn.dataset.target);
        const show = inp.type === "password";
        inp.type = show ? "text" : "password";
        btn.textContent = show ? t("hide") : t("show");
      };
    });
    if (showGoogle) {
      setTimeout(() => mountGoogleButton(el.querySelector(".google-btn-wrap")), 0);
    }
    return el;
  }

  App.routes.login = () => {
    const el = authShell(
      "login",
      `<form id="af">
        <label for="email">${esc(t("emailLabel"))}</label>
        <input id="email" type="email" autocomplete="email" inputmode="email" placeholder="${esc(t("emailPh"))}" required>
        <label for="pw">${esc(t("pwLabel"))}</label>
        <div class="pw-wrap">
          <input id="pw" type="password" autocomplete="current-password" placeholder="${esc(t("pwPh"))}" required>
          <button type="button" class="pw-toggle" data-target="pw">${esc(t("show"))}</button>
        </div>
        <button type="submit" class="big">${esc(t("signInBtn"))}</button>
      </form>`,
      `<a href="#forgot">${esc(t("forgotLink"))}</a>`
    );
    el.querySelector("#af").onsubmit = (ev) => {
      ev.preventDefault();
      run(async () => {
        const r = await api("/auth/login", { body: { email: val(el, "email"), password: val(el, "pw") } });
        App.user = r.user;
        go(App.postAuthRoute || "home");
        App.postAuthRoute = null;
        window.render();
      });
    };
    return el;
  };

  App.routes.register = () => {
    const el = authShell(
      "register",
      `<form id="af">
        <label for="name">${esc(t("nameLabel"))}</label>
        <input id="name" type="text" autocomplete="name" placeholder="${esc(t("namePh"))}" required>
        <label for="email">${esc(t("emailLabel"))}</label>
        <input id="email" type="email" autocomplete="email" inputmode="email" placeholder="${esc(t("emailPh"))}" required>
        <div class="row2">
          <div>
            <label for="mobile">${esc(t("mobileLabel"))}</label>
            <input id="mobile" type="tel" autocomplete="tel" inputmode="tel" placeholder="+91 98765 43210">
          </div>
          <div>
            <label for="district">${esc(t("districtLabel"))}</label>
            <input id="district" type="text" placeholder="${esc(t("districtPh"))}">
          </div>
        </div>
        <label for="pw">${esc(t("pwLabel"))}</label>
        <div class="pw-wrap">
          <input id="pw" type="password" autocomplete="new-password" placeholder="${esc(t("pwHintPh"))}" required>
          <button type="button" class="pw-toggle" data-target="pw">${esc(t("show"))}</button>
        </div>
        <button type="submit" class="big">${esc(t("createAccBtn"))}</button>
      </form>`,
      `<a href="#login">${esc(t("hasAccLink"))}</a>`
    );
    el.querySelector("#af").onsubmit = (ev) => {
      ev.preventDefault();
      run(async () => {
        const r = await api("/auth/register", {
          body: {
            fullName: val(el, "name"),
            email: val(el, "email"),
            mobile: val(el, "mobile") || undefined,
            district: val(el, "district") || undefined,
            password: val(el, "pw"),
          },
        });
        App.user = r.user;
        go(App.postAuthRoute || "home");
        App.postAuthRoute = null;
        window.render();
      });
    };
    return el;
  };

  App.routes.forgot = () => {
    const el = authShell(
      "forgot",
      `<form id="af">
        <h2>${esc(t("forgotTitle"))}</h2>
        <p class="sub">${esc(t("forgotDesc"))}</p>
        <label for="email">${esc(t("emailLabel"))}</label>
        <input id="email" type="email" autocomplete="email" inputmode="email" placeholder="${esc(t("emailPh"))}" required>
        <button type="submit" class="big">${esc(t("sendResetBtn"))}</button>
      </form>`,
      `<a href="#login">${esc(t("backLogin"))}</a>`
    );
    el.querySelector("#af").onsubmit = (ev) => {
      ev.preventDefault();
      run(async () => {
        await api("/auth/forgot-password", { body: { email: val(el, "email") } });
        toast(t("resetSent"));
      });
    };
    return el;
  };
})();
