/* My Reports Screen — Clean, Simple, No Clutter */
window.renderEvidenceDetail = (x, admin) => {
  const mapId = "evmap-" + Math.random().toString(36).slice(2, 8);
  const imgUrl = (k) => `/api/liveproof/${encodeURIComponent(x.id)}/image/${k}`;
  const html = `
    <article class="c">
      <div class="card-head">
        <div>
          <h2>${esc(catLabel(x.activityType))} ${statusPill(x.status)}</h2>
          <p class="sub">${esc(x.ref)} · ${esc(fmtDate(x.captureTimestamp))}</p>
        </div>
      </div>
      <div class="imgs">
        <figure>
          <img src="${imgUrl("evidence")}" data-lb="${imgUrl("evidence")}" data-cap="${esc(t("photoStamped"))}" loading="lazy" alt="${esc(t("photoStamped"))}">
          <figcaption>${esc(t("photoStamped"))}</figcaption>
        </figure>
        <figure>
          <img src="${imgUrl("original")}" data-lb="${imgUrl("original")}" data-cap="${esc(t("photoOriginal"))}" loading="lazy" alt="${esc(t("photoOriginal"))}">
          <figcaption>${esc(t("photoOriginal"))}</figcaption>
        </figure>
      </div>
      <dl class="kv">
        <dt>${esc(t("detailCategory"))}</dt><dd>${esc(catLabel(x.activityType))}</dd>
        <dt>${esc(t("detailLocation"))}</dt><dd>${x.latitude.toFixed(5)}, ${x.longitude.toFixed(5)} (±${Math.round(x.gpsAccuracy)} m)</dd>
        ${x.description ? `<dt>${esc(t("noteLabel"))}</dt><dd>${esc(x.description)}</dd>` : ""}
        ${x.adminRemarks ? `<dt>${esc(t("detailRemarks"))}</dt><dd>${esc(x.adminRemarks)}</dd>` : ""}
      </dl>
      <div id="${mapId}" style="height:250px;margin-top:12px"></div>
      ${admin ? `
        <h3 style="margin-top:16px">${esc(t("admDecisionTitle"))}</h3>
        <textarea id="rm" rows="2" placeholder="${esc(t("admRemarksPh"))}">${esc(x.adminRemarks || "")}</textarea>
        <div class="cam-bar">
          <button type="button" class="a" data-s="UNDER_REVIEW">${ICONS.clock} ${esc(t("admMarkReviewBtn"))}</button>
          <button type="button" class="ok-btn" data-s="VERIFIED">${ICONS.check} ${esc(t("admVerifyBtn"))}</button>
          <button type="button" class="dng" data-s="REJECTED">${ICONS.x} ${esc(t("admRejectBtn"))}</button>
          <button type="button" class="dng" data-del="${esc(x.id)}">${esc(t("admDeleteBtn"))}</button>
        </div>` : ""}
    </article>
  `;
  return {
    html,
    init: (slot) => {
      slot.querySelectorAll("img[data-lb]").forEach((img) => { img.onclick = () => openLightbox(img.dataset.lb, img.dataset.cap); });
      setTimeout(() => {
        const m = L.map(slot.querySelector("#" + mapId)).setView([x.latitude, x.longitude], 16);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(m);
        L.circle([x.latitude, x.longitude], { radius: Math.max(x.gpsAccuracy || 10, 8), color: "#dc2626", weight: 2, fillColor: "#dc2626", fillOpacity: 0.16 }).addTo(m);
        L.circleMarker([x.latitude, x.longitude], { radius: 9, color: "#fff", weight: 2, fillColor: "#dc2626", fillOpacity: 1 }).addTo(m);
        setTimeout(() => m.invalidateSize(), 200);
      });
    },
  };
};

App.routes.liveproof = async () => {
  const { items } = await api("/liveproof/mine");
  let tab = "ALL";
  const TABS = [
    ["ALL", t("tabAll"), () => true],
    ["P", t("tabPending"), (x) => ["SUBMITTED", "UNDER_REVIEW"].includes(x.status)],
    ["VERIFIED", t("tabVerified"), (x) => x.status === "VERIFIED"],
    ["REJECTED", t("tabRejected"), (x) => x.status === "REJECTED"],
  ];

  const el = H(`
    <section>
      <div class="c">
        <div class="card-head">
          <h2>${esc(t("evTitle"))}</h2>
          <a class="b sm" href="#lpnew">${ICONS.camera} ${esc(t("evNewBtn"))}</a>
        </div>
        <div class="tabs" id="evTabs" role="tablist"></div>
        <div id="evList"></div>
      </div>
      <div id="evDetail"></div>
    </section>
  `);

  const draw = () => {
    el.querySelector("#evTabs").innerHTML = TABS.map(([k, lbl, fn]) =>
      `<button type="button" class="tab-btn ${tab === k ? "on" : ""}" data-k="${k}">${esc(lbl)} <span class="cnt">${items.filter(fn).length}</span></button>`
    ).join("");
    el.querySelectorAll("#evTabs button").forEach((b) => { b.onclick = () => { tab = b.dataset.k; draw(); }; });

    const list = items.filter(TABS.find((x) => x[0] === tab)[2]);
    el.querySelector("#evList").innerHTML = list.length
      ? list.map((x) => {
          const thumb = `/api/liveproof/${encodeURIComponent(x.id)}/image/evidence`;
          return `<div class="r">
            <img class="r-thumb" src="${thumb}" data-lb="${thumb}" data-cap="${esc(x.ref)}" loading="lazy" alt="${esc(catLabel(x.activityType))}">
            <div class="r-main">
              <div class="r-title">${esc(catLabel(x.activityType))} ${statusPill(x.status)}</div>
              <div class="r-meta">${esc(x.ref)} · ${esc(fmtShortDate(x.serverTimestamp))}</div>
            </div>
            <div class="r-actions"><button type="button" class="a sm" data-id="${x.id}">${esc(t("viewDetails"))}</button></div>
          </div>`;
        }).join("")
      : `<div class="empty-state">
          <span class="empty-icon">${ICONS.evidence}</span>
          <b>${esc(t("evEmptyTitle"))}</b>
          <a class="b" href="#lpnew">${ICONS.camera} ${esc(t("heroBtn"))}</a>
        </div>`;

    el.querySelectorAll(".r-thumb").forEach((img) => { img.onclick = () => openLightbox(img.dataset.lb, img.dataset.cap); });
    el.querySelectorAll("button[data-id]").forEach((btn) => {
      btn.onclick = () => run(async () => {
        const x = (await api("/liveproof/" + btn.dataset.id)).evidence;
        const d = renderEvidenceDetail(x, false);
        const slot = el.querySelector("#evDetail");
        slot.innerHTML = d.html;
        d.init(slot);
        slot.scrollIntoView({ behavior: "smooth" });
      });
    });
  };

  draw();
  return el;
};
