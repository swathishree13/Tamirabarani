/* ALL USERS Pollution Map — Clean Layout Matching Reference Cards (Photo + Waste Type) */
App.routes.map = async () => {
  const [repRes, lpRes] = await Promise.all([
    api("/reports").catch(() => ({ items: [] })),
    api("/liveproof/map").catch(() => ({ items: [] })),
  ]);

  const spots = [];
  for (const r of (repRes.items || [])) {
    if (r.status !== "VERIFIED") continue;
    spots.push({
      id: "r-" + r.id,
      lat: r.lat, lng: r.lng,
      category: r.category,
      status: r.status,
      description: r.description || r.address || "",
      date: r.createdAt,
      mine: !!r.mine,
      imageUrl: r.photoUrl || null,
      ref: "", acc: null,
    });
  }
  for (const e of (lpRes.items || [])) {
    if (e.status !== "VERIFIED") continue;
    spots.push({
      id: "l-" + e.id,
      lat: e.latitude, lng: e.longitude,
      category: e.activityType,
      status: e.status,
      description: e.description || "",
      date: e.serverTimestamp,
      mine: !!e.mine,
      imageUrl: e.imageUrl || `/api/liveproof/${encodeURIComponent(e.id)}/preview`,
      ref: e.ref || "", acc: e.gpsAccuracy || null,
    });
  }
  spots.sort((a, b) => new Date(b.date) - new Date(a.date));

  let activeCat = "ALL";
  let searchQ = "";
  let map = null;
  let layerGroup = null;
  const markerById = new Map();

  const el = H(`
    <section>
      <div class="c">
        <div class="card-head">
          <h2>${esc(t("mapTitle"))}</h2>
          <span class="chip" id="mapCountChip">${esc(t("mapCount", { n: spots.length }))}</span>
        </div>

        <div class="search-wrap">
          ${ICONS.search}
          <input id="mapSearch" type="search" placeholder="${esc(t("mapSearchPh"))}" aria-label="${esc(t("mapSearchPh"))}">
        </div>

        <div class="tabs" id="catFilters" role="tablist">
          <button type="button" class="tab-btn on" data-cat="ALL">${ICONS.all}<span>${esc(t("catAll"))}</span> <span class="cnt">${spots.length}</span></button>
          ${window.CAT_KEYS.map((k) =>
            `<button type="button" class="tab-btn" data-cat="${k}">${CAT_ICONS[k]}<span>${esc(catLabel(k))}</span> <span class="cnt">${spots.filter((s) => s.category === k).length}</span></button>`
          ).join("")}
        </div>

        <div id="map" style="height:440px"></div>
      </div>

      <div class="feed-panel">
        <div class="feed-heading">
          <h2>${esc(t("mapTitle"))}</h2>
          <span class="chip" id="listCountChip">${spots.length}</span>
        </div>
        <div id="mapCards"></div>
      </div>
    </section>
  `);

  function filtered() {
    const q = searchQ.trim().toLowerCase();
    return spots.filter((s) => {
      if (activeCat !== "ALL" && s.category !== activeCat) return false;
      if (!q) return true;
      return catLabel(s.category).toLowerCase().includes(q)
        || s.category.toLowerCase().includes(q)
        || (s.description || "").toLowerCase().includes(q)
        || (s.ref || "").toLowerCase().includes(q);
    });
  }

  function popupHtml(s) {
    const cap = `${catLabel(s.category)}${s.ref ? " · " + s.ref : ""}`;
    return `<div class="map-popup">
      ${s.imageUrl ? `<img src="${esc(s.imageUrl)}" data-lb="${esc(s.imageUrl)}" data-cap="${esc(cap)}" alt="${esc(catLabel(s.category))}" loading="lazy">` : ""}
      <div class="map-popup-title">${esc(catLabel(s.category))} ${statusPill(s.status)}</div>
      <div class="map-popup-meta">${esc(fmtShortDate(s.date))}${s.acc ? ` · ±${Math.round(s.acc)} m` : ""}</div>
      ${s.description ? `<p class="map-popup-desc">${esc(s.description)}</p>` : ""}
    </div>`;
  }

  function draw() {
    const list = filtered();
    el.querySelector("#mapCountChip").textContent = t("mapCount", { n: list.length });
    el.querySelector("#listCountChip").textContent = String(list.length);

    if (layerGroup) {
      layerGroup.clearLayers();
      markerById.clear();
      const pts = [];
      for (const s of list) {
        const html = popupHtml(s);
        const onOpen = (ev) => {
          const img = ev.popup.getElement()?.querySelector("img[data-lb]");
          if (img) img.onclick = () => openLightbox(img.dataset.lb, img.dataset.cap);
        };
        // Real-world GPS range circle (visible when zoomed in)
        L.circle([s.lat, s.lng], {
          radius: Math.max(s.acc || 40, 25),
          color: "#dc2626",
          weight: 2,
          fillColor: "#ef4444",
          fillOpacity: 0.16,
        }).addTo(layerGroup).bindPopup(html, { maxWidth: 260, minWidth: 200 }).on("popupopen", onOpen);

        // Screen-space red circled range ring (always visible at every zoom level)
        L.circleMarker([s.lat, s.lng], {
          radius: 18,
          color: "#dc2626",
          weight: 2.5,
          fillColor: "#ef4444",
          fillOpacity: 0.26,
        }).addTo(layerGroup).bindPopup(html, { maxWidth: 260, minWidth: 200 }).on("popupopen", onOpen);

        // Crisp red center dot
        const m = L.circleMarker([s.lat, s.lng], {
          radius: 6,
          color: "#ffffff",
          weight: 2,
          fillColor: "#dc2626",
          fillOpacity: 1,
        }).addTo(layerGroup).bindPopup(html, { maxWidth: 260, minWidth: 200 }).on("popupopen", onOpen);

        markerById.set(s.id, m);
        pts.push([s.lat, s.lng]);
      }
      if (App.focusLoc) {
        const f = App.focusLoc; App.focusLoc = null;
        map.setView([f.lat, f.lng], 17);
      } else if (pts.length && !map._userMoved) {
        map.fitBounds(pts, { maxZoom: 15, padding: [36, 36] });
      }
    }

    const cardsEl = el.querySelector("#mapCards");
    if (!list.length) {
      cardsEl.innerHTML = `<div class="empty-state"><span class="empty-icon">${ICONS.map}</span><b>${esc(t("mapEmptyTitle"))}</b><p>${esc(t("mapEmptyDesc"))}</p></div>`;
      return;
    }

    cardsEl.innerHTML = `<div class="spot-grid">${list.map((s) =>
      `<article class="spot-card" data-spot="${esc(s.id)}" tabindex="0" role="button">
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

    cardsEl.querySelectorAll(".spot-card").forEach((card) => {
      const focusSpot = () => {
        const m = markerById.get(card.dataset.spot);
        const s = list.find((x) => x.id === card.dataset.spot);
        if (m && s && map) {
          map._userMoved = true;
          el.querySelector("#map").scrollIntoView({ behavior: "smooth", block: "center" });
          setTimeout(() => { map.setView([s.lat, s.lng], Math.max(map.getZoom(), 16), { animate: true }); m.openPopup(); }, 250);
        }
      };
      card.onclick = focusSpot;
      card.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); focusSpot(); } };
    });
  }

  el.querySelectorAll("#catFilters button").forEach((b) => {
    b.onclick = () => {
      activeCat = b.dataset.cat;
      el.querySelectorAll("#catFilters button").forEach((x) => x.classList.toggle("on", x.dataset.cat === activeCat));
      draw();
    };
  });
  el.querySelector("#mapSearch").oninput = (ev) => { searchQ = ev.target.value; draw(); };
  draw();

  setTimeout(() => {
    map = L.map(el.querySelector("#map")).setView([8.7, 77.7], 9);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(map);
    layerGroup = L.layerGroup().addTo(map);
    map.on("dragstart", () => { map._userMoved = true; });
    draw();
    setTimeout(() => map.invalidateSize(), 220);
  });

  return el;
};
