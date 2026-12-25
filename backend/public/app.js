/* Thamirabarani Guardian — Clean Core Client (Report, My Evidence, Map, Notifications) */
if (typeof L === "undefined") {
  addEventListener("DOMContentLoaded", () => setTimeout(() => toast("Map library could not load. Check your internet connection and reload."), 500));
} else {
  const _tl = L.tileLayer;
  let bad = 0;
  L.tileLayer = function (u, o = {}) {
    const t = _tl.call(L, u, { referrerPolicy: "strict-origin-when-cross-origin", crossOrigin: true, ...o });
    t.on("tileerror", () => { if (++bad === 4) toast("Map tiles are not loading. Check your internet connection and reload."); });
    return t;
  };
}

let U = null;
let renderGeneration = 0;
let postAuthRoute = null;
let UNREAD_COUNT = 0;

const $ = (s) => document.querySelector(s);
const M = $("#m");

const ICONS = {
  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/></svg>`,
  camera: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  evidence: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`,
  map: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
  logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
  back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`,
  flip: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  x: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  send: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
  inbox: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>`,
};

let toastTimer;
const toast = (t) => {
  const e = $("#msg");
  e.textContent = t;
  e.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { e.style.display = "none"; }, 3600);
};

async function api(p, o = {}) {
  const f = o.body instanceof FormData;
  const r = await fetch("/api" + p, {
    method: o.method || (o.body ? "POST" : "GET"),
    credentials: "include",
    headers: o.body && !f ? { "Content-Type": "application/json" } : {},
    body: o.body ? (f ? o.body : JSON.stringify(o.body)) : undefined,
  });
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && U && !p.startsWith("/auth/")) {
      U = null;
      go("login");
      render();
      j.error = "Session expired. Please log in again.";
    }
    const e = new Error(j.error || "Request failed");
    e.data = j;
    throw e;
  }
  return j;
}

const run = async (fn) => {
  try { await fn(); }
  catch (e) { toast(e.message + (e.data?.fields ? ": " + Object.values(e.data.fields).flat().join(", ") : "")); }
};

const H = (h, ev = {}) => {
  const d = document.createElement("div");
  d.innerHTML = h;
  const e = d.firstElementChild;
  for (const [k, fn] of Object.entries(ev)) {
    e.querySelectorAll(k).forEach((x) => { x.onclick = () => run(() => fn(x)); });
  }
  return e;
};

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const val = (e, id) => e.querySelector("#" + id).value;
const roleLabel = (role) => role === "ADMINISTRATOR" ? "Administrator" : role === "VOLUNTEER" ? "Volunteer" : "Member";

const CATS = {
  PLASTIC: "Plastic",
  FOOD: "Food",
  TEXTILE: "Textile",
  RELIGIOUS: "Religious",
  MEDICAL: "Medical",
  HAZARDOUS: "Hazardous",
  MIXED: "Mixed",
  OTHER: "Other",
};

const routes = {};
const go = (r) => { location.hash = r; };

function nav() {
  const isAdmin = U?.role === "ADMINISTRATOR";
  const items = U
    ? (isAdmin
        ? [
            ["home", "Home", ICONS.home],
            ["lpadmin", "Review", ICONS.shield],
            ["map", "Map", ICONS.map],
            ["notes", "Alerts", ICONS.bell, UNREAD_COUNT],
          ]
        : [
            ["home", "Home", ICONS.home],
            ["lpnew", "Report", ICONS.camera],
            ["liveproof", "Evidence", ICONS.evidence],
            ["map", "Map", ICONS.map],
            ["notes", "Alerts", ICONS.bell, UNREAD_COUNT],
          ])
    : [
        ["login", "Login", ICONS.shield],
        ["register", "Register", ICONS.evidence],
      ];

  const cur = (location.hash.slice(1) || "home").split("/")[0];
  $("#nav").innerHTML =
    items.map(([k, l, ic, badge]) =>
      `<a href="#${k}" class="${cur === k ? "on" : ""}"><span class="nav-ic">${ic}</span><span class="nav-lbl">${l}</span>${badge > 0 ? `<span class="nav-badge">${badge > 99 ? "99+" : badge}</span>` : ""}</a>`
    ).join("") +
    (U ? `<a id="lo" class="logout-link" title="Logout"><span class="nav-ic">${ICONS.logout}</span><span class="nav-lbl">Logout</span></a>` : "");

  if (U) {
    $("#lo").onclick = () => run(async () => {
      await api("/auth/logout", { method: "POST", body: {} });
      U = null;
      UNREAD_COUNT = 0;
      go("login");
      render();
    });
  }
}

async function render() {
  const generation = ++renderGeneration;
  nav();
  M.replaceChildren();
  const r = location.hash.slice(1) || (U ? "home" : "login");
  const route = r.split("/")[0];
  M.className = ["login", "register", "forgot"].includes(route) ? "narrow" : "";
  window.scrollTo(0, 0);

  if (!U && !["login", "register", "forgot"].includes(route)) {
    postAuthRoute = r;
    return go("login");
  }

  const f = routes[route] || routes[U ? "home" : "login"];
  await run(async () => {
    const el = await f();
    if (generation !== renderGeneration || r !== (location.hash.slice(1) || (U ? "home" : "login"))) return;
    if (U && route !== "home" && !["login", "register", "forgot"].includes(route)) {
      M.append(H(`<div class="page-head"><a class="backhome" href="#home">${ICONS.back} Back to Home</a></div>`));
    }
    M.append(el);
  });
}

addEventListener("hashchange", render);

function authShell(activeTab, formHtml, events, footHtml = "") {
  const card = H(
    `<div class="auth-card">
      <div class="auth-brand">
        <img src="/thamirabarani-guardian-logo.png" alt="Thamirabarani Guardian">
        <h1>Thamirabarani Guardian</h1>
        <p>Report river pollution with live photo &amp; GPS evidence</p>
      </div>
      ${activeTab !== "forgot" ? `<div class="auth-tabs"><a href="#login" class="${activeTab === "login" ? "on" : ""}">Login</a><a href="#register" class="${activeTab === "register" ? "on" : ""}">Create account</a></div>` : ""}
      ${formHtml}
      ${footHtml ? `<div class="auth-foot">${footHtml}</div>` : ""}
    </div>`,
    events
  );
  card.querySelectorAll(".pw-toggle").forEach((btn) => {
    btn.onclick = () => {
      const inp = card.querySelector("#" + btn.dataset.target);
      const show = inp.type === "password";
      inp.type = show ? "text" : "password";
      btn.textContent = show ? "Hide" : "Show";
    };
  });
  return card;
}

// Wire form submit handler cleanly after returning element
const wrapAuthSubmit = (fn) => () => {
  const el = fn();
  el.querySelector("#af").onsubmit = (ev) => {
    ev.preventDefault();
    run(() => el._submit(el));
  };
  return el;
};

routes.login = wrapAuthSubmit(() => {
  const el = authShell(
    "login",
    `<form id="af">
      <label for="email">Email address</label>
      <input id="email" type="email" autocomplete="email" placeholder="you@example.com" required>
      <label for="pw">Password</label>
      <div class="pw-wrap"><input id="pw" type="password" autocomplete="current-password" placeholder="Enter your password" required><button type="button" class="pw-toggle" data-target="pw">Show</button></div>
      <button type="submit" class="big">Sign in</button>
    </form>`,
    {},
    `<a href="#forgot">Forgot your password?</a>`
  );
  el._submit = async (e) => {
    U = (await api("/auth/login", { body: { email: val(e, "email"), password: val(e, "pw") } })).user;
    go(postAuthRoute || "home");
    postAuthRoute = null;
    render();
  };
  return el;
});

routes.register = wrapAuthSubmit(() => {
  const el = authShell(
    "register",
    `<form id="af">
      <label for="name">Full name</label>
      <input id="name" type="text" autocomplete="name" placeholder="Your full name" required>
      <label for="email">Email address</label>
      <input id="email" type="email" autocomplete="email" placeholder="you@example.com" required>
      <div class="row2">
        <div><label for="mobile">Mobile (optional)</label><input id="mobile" type="tel" autocomplete="tel" placeholder="+91 98765 43210"></div>
        <div><label for="district">District (optional)</label><input id="district" type="text" placeholder="Tirunelveli"></div>
      </div>
      <label for="pw">Password</label>
      <div class="pw-wrap"><input id="pw" type="password" autocomplete="new-password" placeholder="10+ chars, letters &amp; a number" required><button type="button" class="pw-toggle" data-target="pw">Show</button></div>
      <button type="submit" class="big">Create account</button>
    </form>`,
    {},
    `Already have an account? <a href="#login">Sign in</a>`
  );
  el._submit = async (e) => {
    U = (await api("/auth/register", {
      body: {
        fullName: val(e, "name"),
        email: val(e, "email"),
        mobile: val(e, "mobile") || undefined,
        district: val(e, "district") || undefined,
        password: val(e, "pw"),
      },
    })).user;
    go(postAuthRoute || "home");
    postAuthRoute = null;
    render();
  };
  return el;
});

routes.forgot = wrapAuthSubmit(() => {
  const el = authShell(
    "forgot",
    `<form id="af">
      <h2 style="margin-bottom:6px">Reset password</h2>
      <p class="sub">Enter your email and we will send a password reset link if an account exists.</p>
      <label for="email">Email address</label>
      <input id="email" type="email" autocomplete="email" placeholder="you@example.com" required>
      <button type="submit" class="big">Send reset link</button>
    </form>`,
    {},
    `<a href="#login">Back to login</a>`
  );
  el._submit = async (e) => {
    await api("/auth/forgot-password", { body: { email: val(e, "email") } });
    toast("If the account exists, a reset link was sent.");
  };
  return el;
});

routes.home = async () => {
  const adm = U.role === "ADMINISTRATOR";
  const name = esc(U.profile?.fullName || "User");

  if (adm) {
    const st = await api("/admin/stats").catch(() => ({ users: 0, reports: 0, liveEvidence: 0, pendingReviews: 0, verifiedEvidence: 0 }));
    return H(
      `<div class="home-shell">
        <section class="welcome-banner">
          <div class="welcome-copy">
            <small>Administration</small>
            <h1>Welcome, ${name}</h1>
            <p>Verify submitted pollution reports, monitor verified river locations, and send updates to users.</p>
          </div>
          <span class="role-pill">${roleLabel(U.role)}</span>
        </section>

        <div class="stat-strip cols-4">
          <div class="stat-card warn"><b>${st.pendingReviews}</b><span>Pending Reviews</span></div>
          <div class="stat-card accent"><b>${st.verifiedEvidence}</b><span>Verified Evidence</span></div>
          <div class="stat-card"><b>${st.reports}</b><span>Total Reports</span></div>
          <div class="stat-card"><b>${st.users}</b><span>Users</span></div>
        </div>

        <div class="section-label"><h3>Core Tools</h3></div>
        <div class="option-grid">
          <a class="option-card" href="#lpadmin">
            <div class="option-top">
              <span class="option-icon review">${ICONS.shield}</span>
              <span class="option-pill ${st.pendingReviews > 0 ? "alert" : ""}">${st.pendingReviews} pending</span>
            </div>
            <div>
              <b>Review Reports</b>
              <p>Inspect live camera photos, GPS coordinates, and verify or reject submissions.</p>
            </div>
            <span class="option-link">Open reviews ${ICONS.arrow}</span>
          </a>

          <a class="option-card" href="#map">
            <div class="option-top">
              <span class="option-icon map">${ICONS.map}</span>
              <span class="option-pill">${st.verifiedEvidence} pins</span>
            </div>
            <div>
              <b>Verified Reports Map</b>
              <p>Explore all verified pollution and live-evidence locations across the basin.</p>
            </div>
            <span class="option-link">Open map ${ICONS.arrow}</span>
          </a>

          <a class="option-card" href="#notes">
            <div class="option-top">
              <span class="option-icon notes">${ICONS.bell}</span>
              <span class="option-pill">Broadcast</span>
            </div>
            <div>
              <b>Notifications</b>
              <p>Send important river updates and alerts to users and volunteers.</p>
            </div>
            <span class="option-link">Send update ${ICONS.arrow}</span>
          </a>
        </div>
      </div>`
    );
  }

  const st = await api("/users/me/stats").catch(() => ({ reports: 0, liveEvidence: 0, verifiedEvidence: 0, pendingEvidence: 0, unreadNotifications: 0 }));
  UNREAD_COUNT = st.unreadNotifications || 0;
  nav();

  return H(
    `<div class="home-shell">
      <section class="welcome-banner">
        <div class="welcome-copy">
          <small>Welcome back</small>
          <h1>Hello, ${name}</h1>
          <p>Help keep the Thamirabarani river clean by submitting live photo and GPS pollution reports.</p>
        </div>
        <span class="role-pill">${roleLabel(U.role)}</span>
      </section>

      <div class="stat-strip">
        <div class="stat-card"><b>${st.liveEvidence}</b><span>Submitted Reports</span></div>
        <div class="stat-card accent"><b>${st.verifiedEvidence}</b><span>Verified</span></div>
        <div class="stat-card warn"><b>${st.unreadNotifications}</b><span>Unread Alerts</span></div>
      </div>

      <a class="hero-action" href="#lpnew">
        <span class="hero-icon">${ICONS.camera}</span>
        <span class="hero-text">
          <b>Submit a Live Report</b>
          <small>Capture a live photo and automatically attach your verified GPS location.</small>
        </span>
        <span class="hero-cta">Start now ${ICONS.arrow}</span>
      </a>

      <div class="section-label"><h3>Your Options</h3></div>
      <div class="option-grid">
        <a class="option-card" href="#liveproof">
          <div class="option-top">
            <span class="option-icon">${ICONS.evidence}</span>
            <span class="option-pill">${st.liveEvidence} total</span>
          </div>
          <div>
            <b>My Evidence</b>
            <p>View all reports you have submitted, inspect captured photos, and track verification status.</p>
          </div>
          <span class="option-link">View evidence ${ICONS.arrow}</span>
        </a>

        <a class="option-card" href="#map">
          <div class="option-top">
            <span class="option-icon map">${ICONS.map}</span>
            <span class="option-pill">Live map</span>
          </div>
          <div>
            <b>Pollution Map</b>
            <p>See your verified reported locations pinned on an interactive map with GPS accuracy.</p>
          </div>
          <span class="option-link">Open map ${ICONS.arrow}</span>
        </a>

        <a class="option-card" href="#notes">
          <div class="option-top">
            <span class="option-icon notes">${ICONS.bell}</span>
            <span class="option-pill ${st.unreadNotifications > 0 ? "alert" : ""}">${st.unreadNotifications > 0 ? `${st.unreadNotifications} unread` : "All caught up"}</span>
          </div>
          <div>
            <b>Notifications</b>
            <p>Read verification updates and admin alerts, and manage your notification preferences.</p>
          </div>
          <span class="option-link">Open alerts ${ICONS.arrow}</span>
        </a>
      </div>

      <div class="how-strip">
        <div class="how-step"><span class="how-num">1</span><div><b>Capture live photo</b><small>Use your camera directly to ensure fresh evidence.</small></div></div>
        <div class="how-step"><span class="how-num">2</span><div><b>Lock GPS location</b><small>Exact coordinates and accuracy are stamped automatically.</small></div></div>
        <div class="how-step"><span class="how-num">3</span><div><b>Get verified</b><small>Track admin review updates and see verified pins on the map.</small></div></div>
      </div>
    </div>`
  );
};

// Redirect legacy hashes cleanly to active options
routes.report = () => { go("lpnew"); return H(`<div class="c"><h2>Opening Live Report…</h2></div>`); };
routes.mine = () => { go("liveproof"); return H(`<div class="c"><h2>Opening My Evidence…</h2></div>`); };

routes.map = async () => {
  const canViewAll = U.role === "ADMINISTRATOR";
  const [{ items }, ev] = await Promise.all([
    api("/reports"),
    api(canViewAll ? "/liveproof/map" : "/liveproof/mine").catch(() => ({ items: [] })),
  ]);
  const verifiedReports = items.filter((r) => ["VERIFIED", "PRIORITIZED", "CLEANING_IN_PROGRESS", "CLEANING_COMPLETED"].includes(r.status) && (canViewAll || r.mine));
  const verifiedEvidence = ev.items.filter((x) => x.status === "VERIFIED");
  const totalPins = verifiedReports.length + verifiedEvidence.length;

  const e = H(
    `<div class="c">
      <div class="card-head">
        <div>
          <h2>${canViewAll ? "Verified Reports Map" : "Pollution Map"}</h2>
          <p class="sub">${canViewAll ? "All verified pollution reports and live evidence across the river basin." : "Locations of your verified pollution reports and live evidence."}</p>
        </div>
        <span class="map-legend"><span class="dot red"></span>${totalPins} verified location${totalPins === 1 ? "" : "s"}</span>
      </div>
      <div id="map" style="height:500px"></div>
    </div>`
  );

  setTimeout(() => {
    const map = L.map("map").setView([8.7, 77.7], 9);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(map);
    const pts = [];

    verifiedReports.forEach((r) => {
      const c = "#dc2626";
      L.circleMarker([r.lat, r.lng], { radius: 10, color: c, weight: 3, fillColor: c, fillOpacity: 0.55 })
        .addTo(map)
        .bindPopup(`<b>Verified report</b><br>${esc(CATS[r.category] || r.category)}<br>${esc(r.status.replace(/_/g, " "))}`);
      pts.push([r.lat, r.lng]);
    });

    verifiedEvidence.forEach((x) => {
      L.circle([x.latitude, x.longitude], { radius: Math.max(x.gpsAccuracy, 8), color: "#dc2626", weight: 2, fillColor: "#dc2626", fillOpacity: 0.16 })
        .addTo(map)
        .bindPopup(`<b>Verified live report ${esc(x.ref)}</b><br>${esc(CATS[x.activityType] || x.activityType)}<br>Accuracy: ±${Math.round(x.gpsAccuracy)} m`);
      pts.push([x.latitude, x.longitude]);
    });

    if (FOCUS) {
      const f = FOCUS;
      FOCUS = null;
      L.circle([f.lat, f.lng], { radius: Math.max(f.acc || 0, 15), color: "#dc2626", weight: 3, fillColor: "#dc2626", fillOpacity: 0.25 }).addTo(map);
      L.circleMarker([f.lat, f.lng], { radius: 8, color: "#fff", weight: 2, fillColor: "#dc2626", fillOpacity: 1 })
        .addTo(map)
        .bindPopup(`<b>Submitted location</b><br>${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}`)
        .openPopup();
      map.setView([f.lat, f.lng], 17);
    } else if (pts.length) {
      map.fitBounds(pts, { maxZoom: 16, padding: [30, 30] });
    }
    setTimeout(() => map.invalidateSize(), 200);
  });

  return e;
};

routes.notes = async () => {
  if (U.role === "ADMINISTRATOR") {
    const w = H(
      `<div class="c">
        <div class="card-head">
          <div>
            <h2>Send Notification</h2>
            <p class="sub">Share announcements or river-safety alerts with users.</p>
          </div>
        </div>
        <label for="aud">Audience</label>
        <select id="aud">
          <option value="">Everyone</option>
          <option value="PUBLIC_USER">Members</option>
          <option value="VOLUNTEER">Volunteers</option>
          <option value="ADMINISTRATOR">Administrators</option>
        </select>
        <label for="nt">Title</label>
        <input id="nt" placeholder="e.g. Heavy flow alert near Tirunelveli">
        <label for="nb">Message</label>
        <textarea id="nb" rows="4" placeholder="Write a clear, helpful message for recipients..."></textarea>
        <button id="send">${ICONS.send} Send notification</button>
      </div>`,
      {
        "#send": async () => {
          const title = val(w, "nt").trim();
          const body = val(w, "nb").trim();
          const role = val(w, "aud") || undefined;
          if (title.length < 3 || body.length < 3) throw new Error("Title and message must be at least 3 characters");
          const r = await api("/admin/broadcast", { body: { title, body, role } });
          w.querySelector("#nt").value = "";
          w.querySelector("#nb").value = "";
          toast(`Notification sent to ${r.sent} user${r.sent === 1 ? "" : "s"}`);
        },
      }
    );
    return w;
  }

  const [{ items }, { prefs }] = await Promise.all([api("/users/me/notifications"), api("/users/me/preferences")]);
  const unread = items.filter((n) => !n.readAt);
  UNREAD_COUNT = unread.length;
  nav();

  return H(
    `<div>
      <div class="c">
        <div class="card-head">
          <div>
            <h2>Notifications</h2>
            <p class="sub">Updates on your pollution reports and announcements.</p>
          </div>
          ${unread.length ? `<button class="a sm" id="readAll">Mark all read (${unread.length})</button>` : ""}
        </div>
        ${items.length
          ? items.map((n) =>
              `<div class="r ${n.readAt ? "" : "unread"}">
                <div class="r-main">
                  <div class="r-title">${esc(n.title)}${n.readAt ? "" : `<span class="chip wait">New</span>`}</div>
                  <div class="r-meta" style="color:var(--ink-soft);margin-bottom:3px">${esc(n.body)}</div>
                  <div class="r-meta">${new Date(n.createdAt).toLocaleString()}</div>
                </div>
                ${n.readAt ? "" : `<div class="r-actions"><button class="a sm rd" data-i="${n.id}">Mark read</button></div>`}
              </div>`
            ).join("")
          : `<div class="empty-state"><span class="empty-icon">${ICONS.inbox}</span><b>No notifications yet</b><p>You will see report verification updates and alerts here.</p></div>`
        }
      </div>

      <div class="c">
        <h3 style="margin-top:0">Preferences</h3>
        <label class="toggle-row" for="inApp">
          <span>
            <b>In-app notifications</b>
            <small>Receive report status updates and river alerts inside the app.</small>
          </span>
          <input type="checkbox" id="inApp" ${prefs.inApp !== false ? "checked" : ""}>
        </label>
        <button id="sp">${ICONS.check} Save preferences</button>
      </div>
    </div>`,
    {
      ".rd": async (x) => {
        await api(`/users/me/notifications/${x.dataset.i}/read`, { body: {} });
        render();
      },
      "#readAll": async () => {
        await Promise.all(unread.map((n) => api(`/users/me/notifications/${n.id}/read`, { body: {} })));
        toast("All notifications marked as read");
        render();
      },
      "#sp": async () => {
        await api("/users/me/preferences", { method: "PUT", body: { inApp: $("#inApp").checked, push: false } });
        toast("Preferences saved");
      },
    }
  );
};

addEventListener("load", async () => {
  try { U = (await api("/auth/me")).user; } catch {}
  render();
});
