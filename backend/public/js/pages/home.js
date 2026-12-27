/* Clean Reference-Inspired Home — Bold Hero, Quick Pills, Dual-Label Tile Grid, Search + Dark Cards */
App.routes.home = async () => {
  const U = App.user;
  const adm = U.role === "ADMINISTRATOR";
  const lang = window.getLang();

  const [repRes, lpRes, stRes, noticeRes] = await Promise.all([
    api("/reports").catch(() => ({ items: [] })),
    api("/liveproof/map").catch(() => ({ items: [] })),
    adm
      ? api("/admin/stats").catch(() => ({ pendingReviews: 0 }))
      : api("/users/me/stats").catch(() => ({ unreadNotifications: 0 })),
    api("/notice").catch(() => ({ notice: null })),
  ]);
  const notice = noticeRes?.notice;
  const hideNotice = notice && notice.enabled === false;
  const hasNoticeData = notice && (notice.title || notice.location || notice.date || notice.time);
  const noticeHtml = hideNotice ? "" : `
    <div class="notice-board" role="region" aria-label="${esc(t("nbBadge"))}">
      <div class="notice-top">
        <span class="notice-pill">${ICONS.megaphone}<span>${esc(t("nbBadge"))}</span></span>
        ${notice?.title ? `<b>${esc(notice.title)}</b>` : ""}
      </div>
      ${hasNoticeData ? `
        <div class="notice-meta">
          ${notice.location ? `<div class="notice-item"><span class="ni-ic">${ICONS.map}</span><span>${esc(notice.location)}</span></div>` : ""}
          ${notice.date ? `<div class="notice-item"><span class="ni-ic">${ICONS.calendar}</span><span>${esc(notice.date)}</span></div>` : ""}
          ${notice.time ? `<div class="notice-item"><span class="ni-ic">${ICONS.clock}</span><span>${esc(notice.time)}</span></div>` : ""}
        </div>` : `<p class="notice-empty">${esc(t("nbEmptyText"))}</p>`}
    </div>`;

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

  const el = H(`
    <section>
      <a class="hero-banner" href="#${adm ? "lpadmin" : "lpnew"}" aria-label="${esc(heroTitle + " - " + heroSub)}">
        <img src="/hero-banner.jpg?v=20261225-v8" alt="${esc(heroTitle + " - " + heroSub)}">
      </a>

      <div class="home-actions">
        ${noticeHtml}
        ${adm
          ? `<a class="home-cta-primary" href="#lpadmin">
               <span class="cta-ic">${ICONS.shield}</span>
               <span class="cta-copy">
                 <b>${lang === "ta" ? "புகார் சரிபார்" : "Check Reports"}</b>
                 <span>${lang === "ta" ? "Check Reports" : "புகார் சரிபார்"} · ${stRes.pendingReviews || 0}</span>
               </span>
               <span class="cta-arrow">${ICONS.arrow}</span>
             </a>
             <a class="home-cta-map" href="#map">
               <span class="map-ic">${ICONS.map}</span>
               <span class="cta-copy">
                 <b>${lang === "ta" ? "புகார் வரைபடம்" : "Pollution Map"}</b>
                 <span>${lang === "ta" ? "Pollution Map" : "புகார் வரைபடம்"}</span>
               </span>
               <span class="chip ok">${spots.length}</span>
             </a>
             <div class="pass-cert-grid">
               <a class="pc-tile" href="#pass-admin">
                 <span class="pc-ic pass">${ICONS.pass}</span>
                 <b>${lang === "ta" ? "பாஸ் & சான்றிதழ்" : "Passes & Certs"}</b>
                 <span>${lang === "ta" ? "Admin Review" : "நிர்வாகம்"}</span>
               </a>
               <a class="pc-tile" href="#notes">
                 <span class="pc-ic cert">${ICONS.bell}</span>
                 <b>${lang === "ta" ? "தகவல் அனுப்பு" : "Send Alert"}</b>
                 <span>${lang === "ta" ? "Send Alert" : "தகவல் அனுப்பு"}</span>
               </a>
             </div>`
          : `<a class="home-cta-primary" href="#lpnew">
               <span class="cta-ic">${ICONS.camera}</span>
               <span class="cta-copy">
                 <b>${lang === "ta" ? "புகார் அளிக்க" : "Report Now"}</b>
                 <span>${lang === "ta" ? "Report Now" : "புகார் அளிக்க"}</span>
               </span>
               <span class="cta-arrow">${ICONS.arrow}</span>
             </a>
             <a class="home-cta-map" href="#map">
               <span class="map-ic">${ICONS.map}</span>
               <span class="cta-copy">
                 <b>${lang === "ta" ? "புகார் வரைபடம்" : "Pollution Map"}</b>
                 <span>${lang === "ta" ? "Pollution Map" : "புகார் வரைபடம்"}</span>
               </span>
               <span class="chip ok">${spots.length}</span>
             </a>
             <div class="pass-cert-grid">
               <a class="pc-tile" href="#pass">
                 <span class="pc-ic pass">${ICONS.pass}</span>
                 <b>${lang === "ta" ? "நுழைவுச் சீட்டு" : "Entry Pass"}</b>
                 <span>${lang === "ta" ? "Entry Pass" : "நுழைவுச் சீட்டு"}</span>
               </a>
               <a class="pc-tile" href="#cert">
                 <span class="pc-ic cert">${ICONS.cert}</span>
                 <b>${lang === "ta" ? "சான்றிதழ்" : "Certificate"}</b>
                 <span>${lang === "ta" ? "Certificate" : "சான்றிதழ்"}</span>
               </a>
             </div>`
        }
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
