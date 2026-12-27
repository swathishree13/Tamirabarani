/* Minimal Shared UI — Reference Header (Bell + Gold Language Pill), Bottom Nav, Pills, Lightbox */
window.statusKind = (s) => {
  if (s === "VERIFIED") return ["ok", ICONS.check];
  if (["REJECTED", "CLOSED"].includes(s)) return ["bad", ICONS.x];
  return ["wait", ICONS.clock];
};

window.statusPill = (s) => {
  const [cls, ic] = window.statusKind(s);
  return `<span class="chip ${cls}">${ic}<span>${esc(window.statusLabel(s))}</span></span>`;
};

window.openLightbox = (src, caption = "") => {
  const root = document.getElementById("lightboxRoot");
  if (!root || !src) return;
  root.innerHTML = `<div class="modal lightbox" role="dialog" aria-modal="true" aria-label="${esc(caption || "Photo")}">
    <div>
      <img src="${esc(src)}" alt="${esc(caption || "Photo")}">
      <div class="lightbox-bar">
        <span>${esc(caption)}</span>
        <button type="button" class="sm a" id="lbClose">${ICONS.x} ${esc(t("close"))}</button>
      </div>
    </div>
  </div>`;
  const close = () => { root.innerHTML = ""; };
  root.querySelector("#lbClose").onclick = close;
  root.querySelector(".modal").onclick = (ev) => { if (ev.target.classList.contains("modal")) close(); };
  const escHandler = (ev) => { if (ev.key === "Escape") { close(); removeEventListener("keydown", escHandler); } };
  addEventListener("keydown", escHandler);
};

window.renderNav = () => {
  const header = document.getElementById("siteHeader");
  const bottomNav = document.getElementById("bottomNav");
  const U = App.user;
  const isAdmin = U?.role === "ADMINISTRATOR";
  const cur = (location.hash.slice(1) || (U ? "home" : "login")).split("/")[0];
  const lang = window.getLang();
  const nextLang = lang === "en" ? "ta" : "en";
  const nextLangLbl = lang === "en" ? "தமிழ்" : "ENGLISH";

  header.innerHTML = `
    <a class="logo" href="${U ? "#home" : "#login"}" aria-label="Thamirabarani Guardian">
      <img class="brand-mark" src="/thamirabarani-guardian-logo.png?v=20261227-v16" alt="">
      <span class="brand-text">
        <strong>${lang === "ta" ? "தாமிரபரணி" : "THAMIRABARANI"}</strong>
        <small>${lang === "ta" ? "காவலன்" : "GUARDIAN"}</small>
      </span>
    </a>
    <div class="header-tools">
      ${U ? `<a class="bell-btn" href="#notes" aria-label="${esc(t("navAlerts"))}">${ICONS.bell}${App.unreadCount > 0 ? `<span class="bell-dot"></span>` : ""}</a>` : ""}
      <button type="button" class="lang-pill" id="btnLang" aria-label="Switch language">${nextLangLbl}</button>
      ${U ? `<button type="button" class="bell-btn" id="btnLogout" aria-label="${esc(t("navLogout"))}" title="${esc(t("navLogout"))}">${ICONS.logout}</button>` : ""}
    </div>
  `;

  header.querySelector("#btnLang").onclick = () => window.setLang(nextLang);
  const lo = header.querySelector("#btnLogout");
  if (lo) {
    lo.onclick = () => run(async () => {
      await api("/auth/logout", { method: "POST", body: {} });
      App.user = null;
      App.unreadCount = 0;
      go("login");
      window.render();
    });
  }

  // Minimal mobile bottom navigation (shown below 768px)
  const links = U
    ? (isAdmin
        ? [
            ["home", t("navHome"), ICONS.home, 0],
            ["lpadmin", t("navReview"), ICONS.shield, 0],
            ["map", t("navMap"), ICONS.map, 0],
            ["notes", t("navAlerts"), ICONS.bell, 0],
          ]
        : [
            ["home", t("navHome"), ICONS.home, 0],
            ["lpnew", t("navReport"), ICONS.camera, 0],
            ["liveproof", t("navEvidence"), ICONS.evidence, 0],
            ["map", t("navMap"), ICONS.map, 0],
          ])
    : [];

  bottomNav.innerHTML = links.map(([k, lbl, ic, badge]) =>
    `<a href="#${k}" class="${cur === k ? "on" : ""}" ${cur === k ? 'aria-current="page"' : ""}>
      ${ic}<span class="lbl">${esc(lbl)}</span>
      ${badge > 0 ? `<span class="nav-badge">${badge > 99 ? "99+" : badge}</span>` : ""}
    </a>`
  ).join("");
};

window.loadingHtml = () => `<div class="c"><div class="loading-box"><div class="spinner" aria-hidden="true"></div><span>${esc(t("loading"))}</span></div></div>`;
