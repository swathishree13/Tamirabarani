/* Notifications Page — Clean Inbox & Admin Broadcast */
App.routes.notes = async () => {
  if (App.user.role === "ADMINISTRATOR") {
    const noticeRes = await api("/notice").catch(() => ({ notice: null }));
    const n = noticeRes?.notice || { title: "", location: "", date: "", time: "", enabled: true };
    const el = H(`
      <section>
        <div class="c">
          <div class="card-head">
            <h2>${esc(t("nbAdminTitle"))}</h2>
            <span class="notice-pill">${ICONS.megaphone}<span>${esc(t("nbBadge"))}</span></span>
          </div>
          <label for="nbTitle">${esc(t("nbTitleLbl"))}</label>
          <input id="nbTitle" type="text" maxlength="140" value="${esc(n.title || "")}" placeholder="${esc(t("nbTitlePh"))}">
          <label for="nbLoc">${esc(t("nbLocLbl"))}</label>
          <input id="nbLoc" type="text" maxlength="200" value="${esc(n.location || "")}" placeholder="${esc(t("nbLocPh"))}">
          <div class="row2">
            <div>
              <label for="nbDate">${esc(t("nbDateLbl"))}</label>
              <input id="nbDate" type="text" maxlength="60" value="${esc(n.date || "")}" placeholder="${esc(t("nbDatePh"))}">
            </div>
            <div>
              <label for="nbTime">${esc(t("nbTimeLbl"))}</label>
              <input id="nbTime" type="text" maxlength="60" value="${esc(n.time || "")}" placeholder="${esc(t("nbTimePh"))}">
            </div>
          </div>
          <label class="toggle-row" for="nbEnabled">
            <span><b>${esc(t("nbShowLbl"))}</b></span>
            <input type="checkbox" id="nbEnabled" ${n.enabled !== false ? "checked" : ""}>
          </label>
          <button type="button" class="big" id="saveNotice">${ICONS.check} ${esc(t("nbSaveBtn"))}</button>
        </div>

        <div class="c">
          <div class="card-head"><h2>${esc(t("bcTitle"))}</h2></div>
          <label for="aud">${esc(t("bcAudience"))}</label>
          <select id="aud">
            <option value="">${esc(t("bcAll"))}</option>
            <option value="PUBLIC_USER">${esc(t("bcMembers"))}</option>
            <option value="VOLUNTEER">${esc(t("bcVols"))}</option>
            <option value="ADMINISTRATOR">${esc(t("bcAdmins"))}</option>
          </select>
          <label for="nt">${esc(t("bcTitleLbl"))}</label>
          <input id="nt" type="text" placeholder="${esc(t("bcTitlePh"))}">
          <label for="nb">${esc(t("bcMsgLbl"))}</label>
          <textarea id="nb" rows="4" placeholder="${esc(t("bcMsgPh"))}"></textarea>
          <button type="button" class="big" id="sendBc">${ICONS.send} ${esc(t("bcSendBtn"))}</button>
        </div>
      </section>
    `, {
      "#saveNotice": async () => {
        await api("/admin/notice", {
          method: "PUT",
          body: {
            title: val(el, "nbTitle").trim(),
            location: val(el, "nbLoc").trim(),
            date: val(el, "nbDate").trim(),
            time: val(el, "nbTime").trim(),
            enabled: el.querySelector("#nbEnabled").checked,
          },
        });
        toast(t("nbSavedToast"));
      },
      "#sendBc": async () => {
        const title = val(el, "nt").trim(), body = val(el, "nb").trim(), role = val(el, "aud") || undefined;
        if (title.length < 3 || body.length < 3) throw new Error(t("bcErrShort"));
        const r = await api("/admin/broadcast", { body: { title, body, role } });
        el.querySelector("#nt").value = ""; el.querySelector("#nb").value = "";
        toast(t("bcSentToast", { n: r.sent }));
      },
    });
    return el;
  }

  const [{ items }, { prefs }] = await Promise.all([api("/users/me/notifications"), api("/users/me/preferences")]);
  const unread = items.filter((n) => !n.readAt);
  App.unreadCount = unread.length;
  renderNav();

  return H(`
    <section>
      <div class="c">
        <div class="card-head">
          <h2>${esc(t("notTitle"))}</h2>
          ${unread.length ? `<button type="button" class="a sm" id="readAll">${ICONS.check} ${esc(t("markAllRead"))}</button>` : ""}
        </div>
        ${items.length
          ? items.map((n) =>
              `<div class="r ${n.readAt ? "" : "unread"}">
                <div class="r-main">
                  <div class="r-title">${esc(n.title)}${n.readAt ? "" : `<span class="chip wait">${esc(t("newBadge"))}</span>`}</div>
                  <div class="r-meta" style="color:var(--ink-2)">${esc(n.body)}</div>
                  <div class="r-meta">${esc(fmtDate(n.createdAt))}</div>
                </div>
                ${n.readAt ? "" : `<div class="r-actions"><button type="button" class="a sm rd" data-i="${n.id}">${esc(t("markRead"))}</button></div>`}
              </div>`
            ).join("")
          : `<div class="empty-state"><span class="empty-icon">${ICONS.inbox}</span><b>${esc(t("notEmptyTitle"))}</b></div>`
        }
      </div>

      <div class="c">
        <label class="toggle-row" for="inApp">
          <span><b>${esc(t("prefInApp"))}</b></span>
          <input type="checkbox" id="inApp" ${prefs.inApp !== false ? "checked" : ""}>
        </label>
        <button type="button" id="savePrefs">${ICONS.check} ${esc(t("savePrefs"))}</button>
      </div>
    </section>
  `, {
    ".rd": async (btn) => { await api(`/users/me/notifications/${btn.dataset.i}/read`, { body: {} }); window.render(); },
    "#readAll": async () => { await Promise.all(unread.map((n) => api(`/users/me/notifications/${n.id}/read`, { body: {} }))); toast(t("savedToast")); window.render(); },
    "#savePrefs": async () => { await api("/users/me/preferences", { method: "PUT", body: { inApp: document.getElementById("inApp").checked, push: false } }); toast(t("savedToast")); },
  });
};
