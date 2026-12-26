/* API Client, Auth State & DOM Helpers */
window.App = {
  user: null,
  unreadCount: 0,
  renderGen: 0,
  postAuthRoute: null,
  focusLoc: null,
  pageAudioText: "",
  routes: {},
  cleanupFns: [],
};

window.$ = (s, root = document) => root.querySelector(s);
window.esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
window.val = (root, id) => {
  const el = root.querySelector("#" + id);
  return el ? el.value : "";
};
window.fmtDate = (d) => {
  try {
    return new Date(d).toLocaleString(window.getLang() === "ta" ? "ta-IN" : "en-IN", {
      day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return new Date(d).toLocaleString();
  }
};
window.fmtShortDate = (d) => {
  try {
    return new Date(d).toLocaleDateString(window.getLang() === "ta" ? "ta-IN" : "en-IN", {
      day: "numeric", month: "short", year: "numeric",
    });
  } catch {
    return new Date(d).toLocaleDateString();
  }
};

let toastTimer;
window.toast = (msg) => {
  const el = document.getElementById("msg");
  if (!el) return;
  el.textContent = msg;
  el.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.display = "none"; }, 3800);
};

window.H = (html, events = {}) => {
  const d = document.createElement("div");
  d.innerHTML = html;
  const e = d.firstElementChild;
  for (const [k, fn] of Object.entries(events)) {
    e.querySelectorAll(k).forEach((x) => {
      x.onclick = () => window.run(() => fn(x));
    });
  }
  return e;
};

window.run = async (fn) => {
  try {
    await fn();
  } catch (e) {
    const extra = e.data?.fields ? ": " + Object.values(e.data.fields).flat().join(", ") : "";
    window.toast((e.message || window.t("netErr")) + extra);
  }
};

window.go = (route) => {
  location.hash = route;
};

window.api = async (path, opts = {}) => {
  const isForm = opts.body instanceof FormData;
  let r;
  try {
    r = await fetch("/api" + path, {
      method: opts.method || (opts.body ? "POST" : "GET"),
      credentials: "include",
      headers: opts.body && !isForm ? { "Content-Type": "application/json" } : {},
      body: opts.body ? (isForm ? opts.body : JSON.stringify(opts.body)) : undefined,
    });
  } catch {
    throw new Error(window.t("netErr"));
  }
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && App.user && !path.startsWith("/auth/")) {
      App.user = null;
      window.go("login");
      window.render();
      j.error = window.t("sessionExpired");
    }
    const e = new Error(j.error || "Request failed");
    e.data = j;
    e.status = r.status;
    throw e;
  }
  return j;
};

window.roleLabel = (role) => {
  if (role === "ADMINISTRATOR") return window.t("roleAdmin");
  if (role === "VOLUNTEER") return window.t("roleVol");
  return window.t("roleMember");
};

window.bestFix = (ms = 9000, good = 500) => new Promise((res) => {
  window.bestFix.err = 0;
  if (!navigator.geolocation) {
    window.bestFix.err = 2;
    return res(null);
  }
  let best = null;
  let done = false;
  let id;
  const fin = () => {
    if (done) return;
    done = true;
    navigator.geolocation.clearWatch(id);
    clearTimeout(timer);
    res(best);
  };
  const timer = setTimeout(fin, ms);
  id = navigator.geolocation.watchPosition(
    (p) => {
      const c = p.coords;
      if (!best || c.accuracy < best.acc) {
        best = { lat: c.latitude, lng: c.longitude, acc: c.accuracy, ts: Date.now() };
      }
      if (best.acc <= good) fin();
    },
    (er) => { window.bestFix.err = er.code; fin(); },
    { enableHighAccuracy: true, maximumAge: 0, timeout: ms }
  );
});
