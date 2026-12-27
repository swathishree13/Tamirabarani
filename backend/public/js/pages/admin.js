/* Admin Report Verification Center — Clean & Minimal */
App.routes.lpadmin = async () => {
  if (App.user.role !== "ADMINISTRATOR") throw new Error("Administrators only");
  let tab = "live";

  const el = H(`
    <section>
      <div class="c">
        <div class="card-head"><h2>${esc(t("admTitle"))}</h2></div>
        <div class="tabs" id="adTabs" role="tablist">
          <button type="button" class="tab-btn on" data-t="live">${esc(t("admTabLive"))} <span class="cnt" id="cLive">0</span></button>
          <button type="button" class="tab-btn" data-t="std">${esc(t("admTabStd"))} <span class="cnt" id="cStd">0</span></button>
          <button type="button" class="tab-btn" data-t="hist">${esc(t("admTabHist"))} <span class="cnt" id="cHist">0</span></button>
        </div>
        <div id="pLive"></div>
        <div id="pStd" hidden></div>
        <div id="pHist" hidden></div>
      </div>
      <div id="adDetail"></div>
    </section>
  `);

  el.querySelectorAll("#adTabs button").forEach((b) => {
    b.onclick = () => {
      tab = b.dataset.t;
      el.querySelectorAll("#adTabs button").forEach((x) => x.classList.toggle("on", x.dataset.t === tab));
      el.querySelector("#pLive").hidden = tab !== "live";
      el.querySelector("#pStd").hidden = tab !== "std";
      el.querySelector("#pHist").hidden = tab !== "hist";
      if (tab !== "live") el.querySelector("#adDetail").innerHTML = "";
    };
  });

  async function load() {
    const [{ items: reports }, { items: evidence }, { items: history }] = await Promise.all([
      api("/admin/reports"), api("/liveproof/admin"), api("/admin/reports/review-history"),
    ]);
    const pendingLive = evidence.filter((x) => ["SUBMITTED", "UNDER_REVIEW"].includes(x.status));
    const pendingStd = reports.filter((r) => ["SUBMITTED", "UNDER_VERIFICATION"].includes(r.status));

    el.querySelector("#cLive").textContent = pendingLive.length;
    el.querySelector("#cStd").textContent = pendingStd.length;
    el.querySelector("#cHist").textContent = history.length;

    el.querySelector("#pLive").innerHTML = pendingLive.length
      ? pendingLive.map((x) => {
          const thumb = `/api/liveproof/${encodeURIComponent(x.id)}/image/evidence`;
          return `<div class="r">
            <img class="r-thumb" src="${thumb}" data-lb="${thumb}" data-cap="${esc(x.ref)}" loading="lazy" alt="${esc(catLabel(x.activityType))}">
            <div class="r-main">
              <div class="r-title">${esc(catLabel(x.activityType))} ${statusPill(x.status)}</div>
              <div class="r-meta">${esc(x.ref)} · ${esc(fmtShortDate(x.serverTimestamp))}</div>
            </div>
            <div class="r-actions">
              <button type="button" class="sm check-live" data-id="${x.id}">${esc(t("admReviewBtn"))}</button>
              <button type="button" class="dng sm del-live" data-id="${x.id}">${esc(t("admDeleteBtn"))}</button>
            </div>
          </div>`;
        }).join("")
      : `<div class="empty-state"><span class="empty-icon">${ICONS.check}</span><b>${esc(t("admAllDone"))}</b></div>`;

    const deleteLive = (id) => run(async () => {
      if (!confirm(t("admDeleteConfirm"))) return;
      await api(`/liveproof/${id}`, { method: "DELETE" });
      toast(t("admDeletedToast"));
      el.querySelector("#adDetail").innerHTML = "";
      await load();
    });
    const deleteStd = (id) => run(async () => {
      if (!confirm(t("admDeleteConfirm"))) return;
      await api(`/reports/${id}`, { method: "DELETE" });
      toast(t("admDeletedToast"));
      await load();
    });

    el.querySelectorAll("#pLive .r-thumb").forEach((img) => { img.onclick = () => openLightbox(img.dataset.lb, img.dataset.cap); });
    el.querySelectorAll(".del-live").forEach((btn) => { btn.onclick = () => deleteLive(btn.dataset.id); });
    el.querySelectorAll(".check-live").forEach((btn) => {
      btn.onclick = () => {
        const x = pendingLive.find((e) => e.id === btn.dataset.id);
        if (!x) return;
        const d = renderEvidenceDetail(x, true);
        const slot = el.querySelector("#adDetail");
        slot.innerHTML = d.html; d.init(slot);
        slot.querySelectorAll("[data-del]").forEach((delBtn) => {
          delBtn.onclick = () => deleteLive(delBtn.dataset.del);
        });
        slot.querySelectorAll("[data-s]").forEach((action) => {
          action.onclick = () => run(async () => {
            const status = action.dataset.s, remarks = slot.querySelector("#rm")?.value;
            if (status === "REJECTED" && !remarks?.trim()) throw new Error(t("admRemarksReq"));
            await api(`/liveproof/${x.id}/review`, { method: "PATCH", body: { status, remarks } });
            toast(status === "VERIFIED" ? t("admVerifiedToast") : status === "REJECTED" ? t("admRejectedToast") : t("admUpdatedToast"));
            slot.innerHTML = ""; await load();
          });
        });
        slot.scrollIntoView({ behavior: "smooth", block: "start" });
      };
    });

    el.querySelector("#pStd").innerHTML = pendingStd.length
      ? pendingStd.map((r) => {
          const thumb = r.photoUrls?.length ? `/api/reports/${encodeURIComponent(r.id)}/photo/0` : null;
          return `<div class="r">
            ${thumb ? `<img class="r-thumb" src="${thumb}" data-lb="${thumb}" data-cap="${esc(catLabel(r.category))}" loading="lazy" alt="${esc(catLabel(r.category))}">` : ""}
            <div class="r-main">
              <div class="r-title">${esc(catLabel(r.category))} ${statusPill(r.status)}</div>
              <div class="r-meta">${esc(fmtShortDate(r.createdAt))} · ${r.location.latitude.toFixed(4)}, ${r.location.longitude.toFixed(4)}</div>
            </div>
            <div class="r-actions">
              <button type="button" class="ok-btn sm rv" data-id="${r.id}" data-s="VERIFIED">${ICONS.check} ${esc(t("admVerifyBtn"))}</button>
              <button type="button" class="a sm rv" data-id="${r.id}" data-s="CLOSED">${ICONS.x} ${esc(t("admRejectBtn"))}</button>
              <button type="button" class="dng sm del-std" data-id="${r.id}">${esc(t("admDeleteBtn"))}</button>
            </div>
          </div>`;
        }).join("")
      : `<div class="empty-state"><span class="empty-icon">${ICONS.check}</span><b>${esc(t("admAllDone"))}</b></div>`;

    el.querySelectorAll("#pStd .r-thumb").forEach((img) => { img.onclick = () => openLightbox(img.dataset.lb, img.dataset.cap); });
    el.querySelectorAll(".del-std").forEach((btn) => { btn.onclick = () => deleteStd(btn.dataset.id); });
    el.querySelectorAll(".rv").forEach((btn) => {
      btn.onclick = () => run(async () => {
        const status = btn.dataset.s;
        await api(`/reports/${btn.dataset.id}/status`, { method: "PATCH", body: { status } });
        toast(status === "VERIFIED" ? t("admVerifiedToast") : t("admRejectedToast"));
        await load();
      });
    });

    el.querySelector("#pHist").innerHTML = history.length
      ? history.map((h) => {
          const st = h.meta?.status || "Updated", ok = st === "VERIFIED", bad = ["REJECTED", "CLOSED"].includes(st);
          const lbl = ok ? t("admResultAccepted") : bad ? t("admResultRejected") : statusLabel(st);
          const report = reports.find((r) => r.id === h.entityId), live = evidence.find((x) => x.id === h.entityId);
          const subject = report ? catLabel(report.category) : live ? live.ref : h.entityId;
          const delBtn = live
            ? `<button type="button" class="dng sm del-hist-live" data-id="${live.id}">${esc(t("admDeleteBtn"))}</button>`
            : report
              ? `<button type="button" class="dng sm del-hist-std" data-id="${report.id}">${esc(t("admDeleteBtn"))}</button>`
              : "";
          return `<div class="r"><div class="r-main"><div class="r-title"><span class="chip ${ok ? "ok" : bad ? "bad" : "wait"}">${ok ? ICONS.check : bad ? ICONS.x : ICONS.clock}<span>${esc(lbl)}</span></span> ${esc(subject)}</div><div class="r-meta">${esc(fmtDate(h.createdAt))}</div></div>${delBtn ? `<div class="r-actions">${delBtn}</div>` : ""}</div>`;
        }).join("")
      : `<div class="empty-state"><span class="empty-icon">${ICONS.inbox}</span><b>${esc(t("admNoHist"))}</b></div>`;

    el.querySelectorAll(".del-hist-live").forEach((btn) => { btn.onclick = () => deleteLive(btn.dataset.id); });
    el.querySelectorAll(".del-hist-std").forEach((btn) => { btn.onclick = () => deleteStd(btn.dataset.id); });
  }

  await load();
  return el;
};
