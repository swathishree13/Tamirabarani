/* Clean 3-Step Pollution Report Page — Photo -> Waste Type -> GPS & Send */
App.routes.lpnew = async () => {
  const cfg = await api("/liveproof/config");
  const MAXA = cfg.maxAccuracyM;
  const name = App.user?.profile?.fullName || t("roleMember");

  let step = 1;
  let selectedCat = "PLASTIC";
  let stream = null;
  let facing = "environment";
  let live = null;
  let fix = null;
  let locked = false;
  let origCanvas = null;
  let origBlob = null;
  let evBlob = null;
  let evUrl = null;
  let capAt = null;
  let wid = null;
  let map = null;
  let marker = null;
  let circle = null;
  let busy = false;
  let key = crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2);

  const stopStream = () => { stream?.getTracks().forEach((tr) => tr.stop()); stream = null; };
  const stopGPS = () => { if (wid != null) { navigator.geolocation?.clearWatch(wid); wid = null; } };
  const stopAll = () => { stopStream(); stopGPS(); };
  App.cleanupFns.push(stopAll);

  const el = H(`
    <section>
      <div class="c">
        <div class="card-head">
          <h2>${esc(t("repTitle"))}</h2>
        </div>

        <div class="steps" role="tablist">
          <button type="button" class="stp cur" id="st1"><span class="sn">1</span><span>${esc(t("step1"))}</span></button>
          <button type="button" class="stp" id="st2"><span class="sn">2</span><span>${esc(t("step2"))}</span></button>
          <button type="button" class="stp" id="st3"><span class="sn">3</span><span>${esc(t("step3"))}</span></button>
        </div>

        <!-- STEP 1: PHOTO -->
        <div id="panel1">
          ${isSecureContext ? "" : `<div class="err">${esc(t("httpsErr"))}</div>`}
          <div class="cam">
            <video id="vid" playsinline muted autoplay hidden></video>
            <img id="shot" alt="${esc(t("step1"))}" hidden>
            <span class="live" id="liveBadge" hidden>LIVE</span>
            <div class="ph" id="ph">
              <span class="ic">${ICONS.camera}</span>
              <p>${esc(t("openCamBtn"))}</p>
            </div>
          </div>
          <div class="err" id="camErr" hidden role="alert"></div>

          <div class="cam-bar" id="barOpen">
            <button type="button" class="big" id="btnOpen">${ICONS.camera} ${esc(t("openCamBtn"))}</button>
          </div>
          <div class="cam-bar" id="barLive" hidden>
            <button type="button" class="a" id="btnFlip">${ICONS.flip} ${esc(t("switchCamBtn"))}</button>
            <button type="button" class="shutter" id="btnSnap" aria-label="${esc(t("snapLabel"))}"></button>
            <button type="button" class="a" id="btnClose">${ICONS.x} ${esc(t("closeCamBtn"))}</button>
          </div>
          <div class="cam-bar" id="barAfter" hidden>
            <button type="button" class="a" id="btnRetake">${ICONS.refresh} ${esc(t("retakeBtn"))}</button>
            <button type="button" id="btnToStep2">${esc(t("nextStepBtn"))} ${ICONS.arrow}</button>
          </div>
        </div>

        <!-- STEP 2: WASTE TYPE -->
        <div id="panel2" hidden>
          <div class="cat-grid" id="catGrid" role="radiogroup">
            ${window.CAT_KEYS.map((k) =>
              `<button type="button" class="cat-tile ${k === selectedCat ? "on" : ""}" data-cat="${k}" role="radio" aria-checked="${k === selectedCat}">
                <span class="ct-ic">${CAT_ICONS[k]}</span>
                <span>${esc(catLabel(k))}</span>
              </button>`
            ).join("")}
          </div>

          <label for="noteInput">${esc(t("noteLabel"))}</label>
          <input id="noteInput" type="text" maxlength="1000" placeholder="${esc(getLang() === "ta" ? "அருகிலுள்ள இடம் அல்லது குறிப்பு..." : "Nearby landmark or short note...")}">

          <div class="cam-bar">
            <button type="button" class="a" id="btnBack1">${ICONS.back} ${esc(t("prevStepBtn"))}</button>
            <button type="button" id="btnToStep3">${esc(t("nextStepBtn"))} ${ICONS.arrow}</button>
          </div>
        </div>

        <!-- STEP 3: GPS & SEND -->
        <div id="panel3" hidden>
          <div class="report-grid">
            <div>
              <div class="gps-box">
                <div class="gps-top">
                  <h4>GPS</h4>
                  <span id="gpsChip" class="chip wait">${ICONS.clock}<span>${esc(t("gpsFinding"))}</span></span>
                </div>
                <dl class="kv" id="gpsKv" hidden>
                  <dt>${esc(t("detailLocation"))}</dt><dd id="gpsCoords">—</dd>
                  <dt>${esc(t("gpsAcc"))}</dt><dd id="gpsAcc">—</dd>
                </dl>
                <button type="button" class="a sm" id="btnRetryGps">${ICONS.locate} ${esc(t("gpsRetry"))}</button>
              </div>
              <div id="map" style="height:240px"></div>
            </div>

            <div>
              <img id="evPreview" alt="${esc(t("photoStamped"))}" style="width:100%;border-radius:14px;border:1px solid var(--line);display:block;cursor:zoom-in;margin-bottom:10px" hidden>
              <dl class="kv">
                <dt>${esc(t("detailCategory"))}</dt><dd id="sumCat">${esc(catLabel(selectedCat))}</dd>
                <dt>${esc(t("noteLabel"))}</dt><dd id="sumNote">—</dd>
              </dl>
              <button type="button" class="big ok-btn" id="btnSubmit" disabled>${ICONS.send} ${esc(t("submitBtn"))}</button>
              <p id="whyNot" style="text-align:center;margin:8px 0 0"><small></small></p>
            </div>
          </div>

          <div class="cam-bar" style="margin-top:16px">
            <button type="button" class="a" id="btnBack2">${ICONS.back} ${esc(t("prevStepBtn"))}</button>
          </div>
        </div>
      </div>
      <div id="mo"></div>
    </section>
  `);

  const q = (s) => el.querySelector(s);
  const show = (s, v) => { q(s).hidden = !v; };
  const curFix = () => (locked ? fix : live);
  const okAcc = (f) => f && f.acc <= MAXA;

  function setStep(n) {
    if (n > 1 && !evBlob) return toast(t("needPhotoFirst"));
    step = n;
    [1, 2, 3].forEach((i) => {
      q("#panel" + i).hidden = i !== step;
      const done = (i === 1 && !!evBlob) || (i === 2 && step > 2);
      q("#st" + i).className = "stp" + (i === step ? " cur" : done ? " done" : "");
    });
    if (step === 3) {
      q("#sumCat").textContent = catLabel(selectedCat);
      q("#sumNote").textContent = q("#noteInput").value.trim() || "—";
      if (evUrl) { q("#evPreview").src = evUrl; q("#evPreview").hidden = false; }
      if (!map) {
        map = L.map(q("#map")).setView([8.7, 77.7], 9);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(map);
      }
      startWatch();
      ui();
      setTimeout(() => map?.invalidateSize(), 200);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function ui() {
    const f = curFix();
    const chip = q("#gpsChip");
    if (f) {
      const good = okAcc(f);
      chip.className = "chip " + (good ? "ok" : "wait");
      chip.innerHTML = (good ? ICONS.check : ICONS.clock) + `<span>${esc(good ? t("gpsReady") : t("gpsLow"))}</span>`;
      q("#gpsKv").hidden = false;
      q("#gpsCoords").textContent = `${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}`;
      q("#gpsAcc").textContent = `±${Math.round(f.acc)} m`;
      if (map) {
        if (marker) marker.setLatLng([f.lat, f.lng]);
        else marker = L.circleMarker([f.lat, f.lng], { radius: 10, color: "#fff", weight: 3, fillColor: "#dc2626", fillOpacity: 1 }).addTo(map);
        if (circle) map.removeLayer(circle);
        circle = L.circle([f.lat, f.lng], { radius: Math.max(f.acc, 8), color: "#dc2626", weight: 2, fillColor: "#dc2626", fillOpacity: 0.16 }).addTo(map);
        if (!map._zoomed || locked) { map.setView([f.lat, f.lng], 17); map._zoomed = true; }
      }
    }
    const why = !evBlob ? t("needPhotoFirst") : !f ? t("needGpsFirst") : !okAcc(f) ? t("needGpsAcc") : "";
    q("#btnSubmit").disabled = !!why || busy;
    q("#whyNot small").textContent = why;
  }

  function startWatch() {
    if (!navigator.geolocation || wid != null) return;
    wid = navigator.geolocation.watchPosition(
      (p) => { live = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, ts: Date.now() }; ui(); },
      (er) => {
        live = null;
        q("#gpsChip").className = "chip bad";
        q("#gpsChip").innerHTML = ICONS.x + `<span>${esc(er.code === 1 ? t("gpsDenied") : t("gpsUnavailable"))}</span>`;
        ui();
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
  }

  async function retryLoc() {
    stopGPS();
    q("#gpsChip").className = "chip wait";
    q("#gpsChip").innerHTML = ICONS.clock + `<span>${esc(t("gpsFinding"))}</span>`;
    const f = await bestFix(10000, MAXA);
    if (f) {
      if (locked) { fix = f; await stamp(); if (evUrl) q("#evPreview").src = evUrl; }
      else live = f;
      startWatch();
    } else {
      q("#gpsChip").className = "chip bad";
      q("#gpsChip").innerHTML = ICONS.x + `<span>${esc(bestFix.err === 1 ? t("gpsDenied") : t("gpsUnavailable"))}</span>`;
    }
    ui();
  }

  async function openCam() {
    show("#camErr", false);
    if (!navigator.mediaDevices?.getUserMedia) {
      q("#camErr").textContent = t("httpsErr");
      return show("#camErr", true);
    }
    stopStream();
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
    } catch (x) {
      q("#camErr").textContent = x.name === "NotAllowedError" ? t("camDenied") : x.name === "NotFoundError" ? t("camNone") : t("camFail");
      return show("#camErr", true);
    }
    const v = q("#vid");
    v.srcObject = stream;
    await v.play().catch(() => {});
    v.style.transform = facing === "user" ? "scaleX(-1)" : "";
    show("#vid", true); show("#liveBadge", true);
    show("#shot", false); show("#ph", false);
    show("#barOpen", false); show("#barAfter", false); show("#barLive", true);
    startWatch();
  }

  function closeCam() {
    stopStream();
    show("#vid", false); show("#liveBadge", false); show("#barLive", false);
    show("#barOpen", !evBlob); show("#ph", !evBlob);
    show("#shot", !!evBlob); show("#barAfter", !!evBlob);
  }

  const stamp = () => new Promise((resolve) => {
    const w = origCanvas.width, h = origCanvas.height;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    ctx.drawImage(origCanvas, 0, 0);
    const d = capAt;
    const lines = [
      "THAMIRABARANI GUARDIAN",
      "LIVE FIELD EVIDENCE",
      "Reporter: " + name,
      "Date: " + d.toLocaleDateString(),
      "Time: " + d.toLocaleTimeString(),
      "Lat: " + (fix ? fix.lat.toFixed(6) : "unavailable"),
      "Lng: " + (fix ? fix.lng.toFixed(6) : "unavailable"),
      "GPS: " + (fix ? Math.round(fix.acc) + " m" : "unavailable"),
    ];
    const fs = Math.max(12, Math.round(w / 50)), lh = fs * 1.45, pw = Math.min(w, fs * 18), ph = lh * lines.length + fs;
    ctx.fillStyle = "rgba(11,46,36,.84)"; ctx.fillRect(0, h - ph, pw, ph);
    ctx.fillStyle = "#EAB336"; ctx.fillRect(0, h - ph, fs * 0.3, ph);
    ctx.textBaseline = "top";
    lines.forEach((line, i) => {
      ctx.fillStyle = i < 2 ? "#EAB336" : "#fff";
      ctx.font = `${i < 2 ? 700 : 500} ${fs}px sans-serif`;
      ctx.fillText(line, fs * 0.8, h - ph + fs * 0.5 + i * lh, pw - fs);
    });
    c.toBlob((b) => {
      evBlob = b;
      if (evUrl) URL.revokeObjectURL(evUrl);
      evUrl = URL.createObjectURL(b);
      q("#shot").src = evUrl;
      resolve();
    }, "image/jpeg", 0.88);
  });

  async function snap() {
    const v = q("#vid");
    if (!v.videoWidth) return;
    q("#btnSnap").disabled = true;
    try {
      const sc = Math.min(1, 1280 / v.videoWidth);
      const c = document.createElement("canvas");
      c.width = Math.round(v.videoWidth * sc);
      c.height = Math.round(v.videoHeight * sc);
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      origCanvas = c; capAt = new Date();
      origBlob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
      const f = (await bestFix(8000, MAXA)) || (live && Date.now() - live.ts < 30000 ? live : null);
      fix = f; locked = !!f;
      await stamp();
      closeCam();
      show("#ph", false); show("#shot", true); show("#barAfter", true);
      setStep(2);
    } finally {
      q("#btnSnap").disabled = false;
    }
  }

  function confirmModal() {
    const f = curFix();
    if (!evBlob || !origBlob || !f || !okAcc(f)) return toast(!evBlob ? t("needPhotoFirst") : !f ? t("needGpsFirst") : t("needGpsAcc"));
    const mo = q("#mo");
    mo.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div>
      <h3 style="margin-top:0">${esc(t("confirmTitle"))}</h3>
      <img src="${evUrl}" alt="${esc(t("photoStamped"))}" style="width:100%;border-radius:12px;margin-bottom:10px">
      <dl class="kv">
        <dt>${esc(t("detailCategory"))}</dt><dd>${esc(catLabel(selectedCat))}</dd>
        <dt>${esc(t("detailLocation"))}</dt><dd>${f.lat.toFixed(5)}, ${f.lng.toFixed(5)} (±${Math.round(f.acc)} m)</dd>
      </dl>
      <div class="cam-bar">
        <button type="button" class="a" id="cfNo">${esc(t("cancelBtn"))}</button>
        <button type="button" class="ok-btn" id="cfYes">${ICONS.check} ${esc(t("confirmSendBtn"))}</button>
      </div>
    </div></div>`;
    mo.querySelector("#cfNo").onclick = () => { mo.innerHTML = ""; };
    mo.querySelector("#cfYes").onclick = async () => {
      const yes = mo.querySelector("#cfYes"), no = mo.querySelector("#cfNo");
      yes.disabled = true; no.disabled = true; yes.textContent = t("submittingBtn");
      try {
        if (busy) return;
        if (!navigator.onLine) throw new Error(t("offlineErr"));
        busy = true;
        const fd = new FormData();
        fd.append("original", origBlob, "original.jpg");
        fd.append("evidence", evBlob, "evidence.jpg");
        fd.append("latitude", f.lat);
        fd.append("longitude", f.lng);
        fd.append("accuracy", f.acc);
        fd.append("capturedAt", capAt.toISOString());
        fd.append("activityType", selectedCat);
        fd.append("clientKey", key);
        const note = q("#noteInput").value.trim();
        if (note) fd.append("description", note);
        const r = await api("/liveproof", { body: fd });
        stopAll(); mo.innerHTML = "";
        const x = r.evidence;
        App.focusLoc = { lat: x.latitude, lng: x.longitude, acc: x.gpsAccuracy };
        el.replaceChildren(H(`
          <div class="c success-card">
            <span class="success-icon">${ICONS.check}</span>
            <h2>${esc(t("successTitle"))}</h2>
            <p class="sub">${esc(t("refLabel"))}: ${esc(x.ref)}</p>
            <div class="cam-bar" style="max-width:480px;margin:16px auto 0">
              <button type="button" id="sucList">${ICONS.evidence} ${esc(t("viewListBtn"))}</button>
              <button type="button" class="a" id="sucMap">${ICONS.map} ${esc(t("viewMapBtn"))}</button>
              <button type="button" class="a" id="sucNew">${ICONS.camera} ${esc(t("sendAnotherBtn"))}</button>
            </div>
          </div>
        `, { "#sucList": () => go("liveproof"), "#sucMap": () => go("map"), "#sucNew": () => window.render() }));
      } catch (err) {
        let box = mo.querySelector("#cfErr");
        if (!box) { box = document.createElement("div"); box.id = "cfErr"; box.className = "err"; mo.querySelector(".modal > div").insertBefore(box, mo.querySelector(".cam-bar")); }
        box.textContent = err.message;
        yes.disabled = false; no.disabled = false; yes.textContent = t("confirmSendBtn");
      } finally { busy = false; }
    };
  }

  q("#btnOpen").onclick = () => run(openCam);
  q("#btnFlip").onclick = () => run(async () => { facing = facing === "environment" ? "user" : "environment"; await openCam(); });
  q("#btnClose").onclick = closeCam;
  q("#btnSnap").onclick = () => run(snap);
  q("#btnRetake").onclick = () => run(async () => {
    stopStream(); origCanvas = origBlob = evBlob = null; locked = false; fix = null; capAt = null;
    key = crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2);
    await openCam();
  });
  q("#btnToStep2").onclick = () => setStep(2);
  q("#btnBack1").onclick = () => setStep(1);
  q("#btnToStep3").onclick = () => setStep(3);
  q("#btnBack2").onclick = () => setStep(2);
  q("#btnRetryGps").onclick = () => run(retryLoc);
  q("#btnSubmit").onclick = confirmModal;
  q("#evPreview").onclick = () => { if (evUrl) openLightbox(evUrl, catLabel(selectedCat)); };
  q("#st1").onclick = () => setStep(1);
  q("#st2").onclick = () => setStep(2);
  q("#st3").onclick = () => setStep(3);

  q("#catGrid").querySelectorAll(".cat-tile").forEach((tile) => {
    tile.onclick = () => {
      selectedCat = tile.dataset.cat;
      q("#catGrid").querySelectorAll(".cat-tile").forEach((x) => {
        const on = x.dataset.cat === selectedCat;
        x.classList.toggle("on", on);
        x.setAttribute("aria-checked", String(on));
      });
    };
  });

  startWatch();
  return el;
};
