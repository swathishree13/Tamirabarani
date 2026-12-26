/* Clean Reference-Inspired Home — Bold Hero, Quick Pills, Dual-Label Tile Grid, Search + Dark Cards */
App.routes.home = async () => {
  const U = App.user;
  const adm = U.role === "ADMINISTRATOR";
  const lang = window.getLang();

  const [repRes, lpRes, stRes] = await Promise.all([
    api("/reports").catch(() => ({ items: [] })),
    api("/liveproof/map").catch(() => ({ items: [] })),
    adm
      ? api("/admin/stats").catch(() => ({ pendingReviews: 0 }))
      : api("/users/me/stats").catch(() => ({ unreadNotifications: 0 })),
  ]);

  if (!adm) {
    App.unreadCount = stRes.unreadNotifications || 0;
    renderNav();
  }

  // Merge admin-approved reported spots for the bottom preview panel
  const spots = [];
  for (const r of (repRes.items || [])) {
    if (r.status !== "VERIFIED") continue;
    spots.push({
      id: "r-" + r.id,
      lat: r.lat,
      lng: r.lng,
      category: r.category,
      status: r.status,
      description: r.description || r.address || "",
      date: r.createdAt,
      imageUrl: r.photoUrl || null,
    });
  }
  for (const e of (lpRes.items || [])) {
    if (e.status !== "VERIFIED") continue;
    spots.push({
      id: "l-" + e.id,
      lat: e.latitude,
      lng: e.longitude,
      category: e.activityType,
      status: e.status,
      description: e.description || "",
      date: e.serverTimestamp,
      imageUrl: e.imageUrl || `/api/liveproof/${encodeURIComponent(e.id)}/preview`,
    });
  }
  spots.sort((a, b) => new Date(b.date) - new Date(a.date));

  const heroTitle = lang === "ta" ? "எங்கே குப்பை உள்ளது?" : "Spot Pollution?";
  const heroSub = lang === "ta" ? "புகைப்படம் எடுத்து உடனே புகார் அளியுங்கள்" : "REPORT WITH LIVE PHOTO & GPS";

  const tiles = adm
    ? [
        ["lpadmin", lang === "ta" ? "புகார் சரிபார்" : "Check Reports", lang === "ta" ? "Check Reports" : "புகார் சரிபார்", true],
        ["map", lang === "ta" ? "புகார் வரைபடம்" : "Pollution Map", lang === "ta" ? "Pollution Map" : "புகார் வரைபடம்", false],
        ["notes", lang === "ta" ? "தகவல் அனுப்பு" : "Send Alert", lang === "ta" ? "Send Alert" : "தகவல் அனுப்பு", false],
      ]
    : [
        ["lpnew", lang === "ta" ? "புகார் அளிக்க" : "Report Now", lang === "ta" ? "Report Now" : "புகார் அளிக்க", true],
        ["liveproof", lang === "ta" ? "என் புகார்கள்" : "My Reports", lang === "ta" ? "My Reports" : "என் புகார்கள்", false],
        ["map", lang === "ta" ? "புகார் வரைபடம்" : "Pollution Map", lang === "ta" ? "Pollution Map" : "புகார் வரைபடம்", false],
        ["notes", lang === "ta" ? "அறிவிப்புகள்" : "Alerts", lang === "ta" ? "Alerts" : "அறிவிப்புகள்", false],
      ];

  const el = H(`
    <section>
      <a class="hero-banner" href="#${adm ? "lpadmin" : "lpnew"}" aria-label="${esc(heroTitle + " - " + heroSub)}">
        <img src="/hero-banner.jpg?v=20261225-v8" alt="${esc(heroTitle + " - " + heroSub)}">
      </a>

      <div class="quick-pills">
        ${adm
          ? `<a class="q-pill" href="#lpadmin">${ICONS.shield}<span>${lang === "ta" ? "சரிபார்ப்பு" : "Reviews"} (${stRes.pendingReviews || 0})</span></a>
             <a class="q-pill" href="#map">${ICONS.map}<span>${lang === "ta" ? "அனைத்து இடங்கள்" : "All Spots"} (${spots.length})</span></a>
             <a class="q-pill" href="#notes">${ICONS.bell}<span>${lang === "ta" ? "அறிவிப்பு" : "Alerts"}</span></a>`
          : `<a class="q-pill" href="#lpnew">${ICONS.camera}<span>${lang === "ta" ? "நேரடி படம்" : "Live Photo"}</span></a>
             <a class="q-pill" href="#map">${ICONS.map}<span>${lang === "ta" ? "இடங்கள்" : "Spots"} (${spots.length})</span></a>
             <a class="q-pill" href="#liveproof">${ICONS.evidence}<span>${lang === "ta" ? "என் பட்டியல்" : "My List"}</span></a>
             <a class="q-pill" href="#notes">${ICONS.bell}<span>${lang === "ta" ? "அறிவிப்பு" : "Alerts"}${App.unreadCount > 0 ? ` (${App.unreadCount})` : ""}</span></a>`
        }
      </div>

      <div class="tile-grid ${adm ? "cols-3" : "cols-4"}">
        ${tiles.map(([href, mainLbl, subLbl, primary]) =>
          `<a class="action-tile ${primary ? "primary" : ""}" href="#${href}">
            <b>${esc(mainLbl)}</b>
            <span>${esc(subLbl)}</span>
          </a>`
        ).join("")}
      </div>

      <div class="feed-panel">
        <div class="feed-search">
          ${ICONS.search}
          <input id="homeSearch" type="search" placeholder="${esc(lang === "ta" ? "குப்பை வகை / இடம் தேடுங்கள்..." : "Search waste type or place...")}" aria-label="${esc(t("mapSearchPh"))}">
        </div>
        <div class="feed-heading">
          <h2>${lang === "ta" ? "சமீபத்திய புகார்கள்" : "Recent Reports"}</h2>
          <a class="q-pill" href="#map">${lang === "ta" ? "வரைபடத்தில் பார்" : "View Map"}</a>
        </div>
        <div id="homeSpots"></div>
      </div>
    </section>
  `);

  const drawSpots = (q = "") => {
    const query = q.trim().toLowerCase();
    const list = spots.filter((s) => {
      if (!query) return true;
      return catLabel(s.category).toLowerCase().includes(query)
        || s.category.toLowerCase().includes(query)
        || (s.description || "").toLowerCase().includes(query);
    }).slice(0, 6);

    const slot = el.querySelector("#homeSpots");
    if (!list.length) {
      slot.innerHTML = `<div class="empty-state">
        <span class="empty-icon">${ICONS.map}</span>
        <b>${esc(t("mapEmptyTitle"))}</b>
        <p>${esc(t("mapEmptyDesc"))}</p>
      </div>`;
      return;
    }

    slot.innerHTML = `<div class="spot-grid">${list.map((s) =>
      `<article class="spot-card" data-lat="${s.lat}" data-lng="${s.lng}" tabindex="0" role="button">
        <div class="spot-card-img">
          ${s.imageUrl ? `<img src="${esc(s.imageUrl)}" loading="lazy" alt="${esc(catLabel(s.category))}">` : ""}
          ${statusPill(s.status)}
        </div>
        <div class="spot-card-body">
          <b>${CAT_ICONS[s.category] || CAT_ICONS.OTHER}<span>${esc(catLabel(s.category))}</span></b>
          <small>${esc(s.description || fmtShortDate(s.date))}</small>
        </div>
      </article>`
    ).join("")}</div>`;

    slot.querySelectorAll(".spot-card").forEach((card) => {
      const open = () => {
        App.focusLoc = { lat: Number(card.dataset.lat), lng: Number(card.dataset.lng) };
        go("map");
      };
      card.onclick = open;
      card.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); open(); } };
    });
  };

  el.querySelector("#homeSearch").oninput = (ev) => drawSpots(ev.target.value);
  drawSpots();
  return el;
};
