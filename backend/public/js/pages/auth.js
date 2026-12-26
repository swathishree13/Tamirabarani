/* Auth Pages — Clean, Minimal, Bilingual */
(function () {
  function authShell(mode, innerHtml, footHtml) {
    const lang = window.getLang();
    const el = H(`
      <div class="auth-card">
        <div class="auth-brand">
          <img src="/thamirabarani-guardian-logo.png" alt="">
          <h1>${lang === "ta" ? "தாமிரபரணி காவலன்" : "Thamirabarani Guardian"}</h1>
          <p>${esc(t("authTagline"))}</p>
        </div>
        ${mode !== "forgot" ? `
          <div class="auth-tabs" role="tablist">
            <a href="#login" role="tab" aria-selected="${mode === "login"}" class="${mode === "login" ? "on" : ""}">${esc(t("loginTab"))}</a>
            <a href="#register" role="tab" aria-selected="${mode === "register"}" class="${mode === "register" ? "on" : ""}">${esc(t("registerTab"))}</a>
          </div>` : ""}
        ${innerHtml}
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
