/* App Router, Cleanup & Boot */
(function () {
  if (typeof L === "undefined") {
    addEventListener("DOMContentLoaded", () => setTimeout(() => toast(t("mapLibErr")), 500));
  } else {
    const _tl = L.tileLayer;
    let bad = 0;
    L.tileLayer = function (u, o = {}) {
      const layer = _tl.call(L, u, { referrerPolicy: "strict-origin-when-cross-origin", crossOrigin: true, ...o });
      layer.on("tileerror", () => { if (++bad === 4) toast(t("mapLibErr")); });
      return layer;
    };
  }

  App.routes.report = () => { go("lpnew"); return H(loadingHtml()); };
  App.routes.mine = () => { go("liveproof"); return H(loadingHtml()); };

  function runCleanups() {
    while (App.cleanupFns.length) {
      const fn = App.cleanupFns.pop();
      try { fn(); } catch {}
    }
  }

  window.render = async () => {
    const gen = ++App.renderGen;
    runCleanups();
    const main = document.getElementById("m");
    const raw = location.hash.slice(1) || (App.user ? "home" : "login");
    const route = raw.split("/")[0];

    renderNav();
    main.className = ["login", "register", "forgot"].includes(route) ? "narrow" : "";

    if (!App.user && !["login", "register", "forgot"].includes(route)) {
      App.postAuthRoute = raw;
      return go("login");
    }

    main.innerHTML = loadingHtml();
    window.scrollTo(0, 0);

    const handler = App.routes[route] || App.routes[App.user ? "home" : "login"];
    await run(async () => {
      const el = await handler();
      if (gen !== App.renderGen || raw !== (location.hash.slice(1) || (App.user ? "home" : "login"))) return;
      main.replaceChildren();
      if (App.user && route !== "home" && !["login", "register", "forgot"].includes(route)) {
        main.append(H(`<div class="page-head"><a class="backhome" href="#home">${ICONS.back} ${esc(t("backHome"))}</a></div>`));
      }
      main.append(el);
    });
  };

  window.onLangChange = () => window.render();
  addEventListener("hashchange", window.render);
  addEventListener("pagehide", runCleanups);

  addEventListener("load", async () => {
    try { App.user = (await api("/auth/session")).user || null; } catch {}
    window.render();
  });
})();
