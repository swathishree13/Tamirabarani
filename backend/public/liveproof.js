/* LiveProof: live camera + GPS field evidence (user + admin screens). Loaded after app.js. */
let FOCUS = null;
const LPS = {
  SUBMITTED: ["Submitted", "wait"],
  UNDER_REVIEW: ["Under review", "wait"],
  VERIFIED: ["Verified", "ok"],
  REJECTED: ["Rejected", "bad"],
};
const pill = (s) => `<span class="chip ${LPS[s][1]}">${LPS[s][0]}</span>`;
const fmt = (d) => new Date(d).toLocaleString();

// Collects GPS readings and keeps the most accurate one (stops early when accuracy <= good metres).
function bestFix(ms = 9000, good = 500) {
  return new Promise((res) => {
    bestFix.err = 0;
    if (!navigator.geolocation) {
      bestFix.err = 2;
      return res(null);
    }
    let best = null;
    let done = false;
    let id;
    const fin = () => {
      if (done) return;
      done = true;
      navigator.geolocation.clearWatch(id);
      clearTimeout(t);
      res(best);
    };
    const t = setTimeout(fin, ms);
    id = navigator.geolocation.watchPosition(
      (p) => {
        const c = p.coords;
        if (!best || c.accuracy < best.acc) {
          best = { lat: c.latitude, lng: c.longitude, acc: c.accuracy, ts: Date.now() };
        }
        if (best.acc <= good) fin();
      },
      (er) => { bestFix.err = er.code; fin(); },
      { enableHighAccuracy: true, maximumAge: 0, timeout: ms }
    );
  });
}

function lpMap(el, lat, lng, acc) {
  const m = L.map(el).setView([lat, lng], 17);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(m);
  L.circle([lat, lng], { radius: Math.max(acc || 10, 8), color: "#dc2626", weight: 2, fillColor: "#dc2626", fillOpacity: 0.15 }).addTo(m);
  L.circleMarker([lat, lng], { radius: 9, color: "#fff", weight: 2, fillColor: "#dc2626", fillOpacity: 1 }).addTo(m);
  return m;
}

function lpDetail(x, admin) {
  const id = "m" + Math.random().toString(36).slice(2, 8);
  const img = (k) => `/api/liveproof/${x.id}/image/${k}`;
  const h = `<div class="c">
    <div class="card-head">
      <div>
        <h2>${esc(x.ref)} ${pill(x.status)}</h2>
        <p class="sub">${CATS[x.activityType] || x.activityType} · Captured ${fmt(x.captureTimestamp)}</p>
      </div>
    </div>
    <div class="imgs">
      <figure><img src="${img("evidence")}" alt="Evidence photo"><figcaption>Stamped evidence photo</figcaption></figure>
      <figure><img src="${img("original")}" alt="Original photo"><figcaption>Original captured photo</figcaption></figure>
    </div>
    <dl class="kv">
      <dt>Submitted by</dt><dd>${esc(x.volunteer?.name || "")}</dd>
      <dt>Category</dt><dd>${esc(CATS[x.activityType] || x.activityType)}</dd>
      <dt>Latitude</dt><dd>${x.latitude.toFixed(6)}</dd>
      <dt>Longitude</dt><dd>${x.longitude.toFixed(6)}</dd>
      <dt>GPS accuracy</dt><dd>±${Math.round(x.gpsAccuracy)} m</dd>
      <dt>Captured (device)</dt><dd>${fmt(x.captureTimestamp)}</dd>
      <dt>Received (server)</dt><dd>${fmt(x.serverTimestamp)}</dd>
      ${x.description ? `<dt>Description</dt><dd>${esc(x.description)}</dd>` : ""}
      ${x.report ? `<dt>Linked report</dt><dd>${esc(CATS[x.report.category])} · ${esc(x.report.status.replace(/_/g, " "))}${x.report.address ? " · " + esc(x.report.address) : ""}</dd>` : ""}
      ${x.verifiedAt ? `<dt>Decision</dt><dd>${esc(x.verifiedBy || "")} · ${fmt(x.verifiedAt)}</dd>` : ""}
      ${x.adminRemarks ? `<dt>Remarks</dt><dd>${esc(x.adminRemarks)}</dd>` : ""}
    </dl>
    <small>Location comes from the device GPS and is recorded as evidence for review. It is not independent proof of physical presence.</small>
    <div id="${id}" style="height:300px;margin-top:12px"></div>
    ${admin ? `<h3>Review decision</h3>
      <textarea id="rm" rows="2" placeholder="Verification remarks (required when rejecting)">${esc(x.adminRemarks || "")}</textarea>
      <div class="bar">
        <button class="a" data-s="UNDER_REVIEW">Mark under review</button>
        <button class="ok-btn" data-s="VERIFIED">${ICONS.check} Verify</button>
        <button class="dng" data-s="REJECTED">${ICONS.x} Reject</button>
      </div>` : ""}
  </div>`;
  return {
    h,
    init: () => setTimeout(() => {
      const m = lpMap(id, x.latitude, x.longitude, x.gpsAccuracy);
      setTimeout(() => m.invalidateSize(), 200);
    }),
  };
}

routes.liveproof = async () => {
  const { items } = await api("/liveproof/mine");
  let tab = "ALL";
  const T = [
    ["ALL", "All", () => 1],
    ["P", "Pending", (x) => ["SUBMITTED", "UNDER_REVIEW"].includes(x.status)],
    ["VERIFIED", "Verified", (x) => x.status === "VERIFIED"],
    ["REJECTED", "Rejected", (x) => x.status === "REJECTED"],
  ];

  const w = H(
    `<div>
      <div class="c">
        <div class="card-head">
          <div>
            <h2>My Evidence</h2>
            <p class="sub">Track every live report you have submitted and check its verification status.</p>
          </div>
          <button id="st">${ICONS.camera} Submit live report</button>
        </div>
        <div class="tabs" id="tb"></div>
        <div id="ls"></div>
      </div>
      <div id="dt"></div>
    </div>`,
    { "#st": () => go("lpnew") }
  );

  const draw = () => {
    w.querySelector("#tb").innerHTML = T.map(([k, l, f]) =>
      `<button class="tab-btn ${tab === k ? "on" : ""}" data-k="${k}">${l} <span>${items.filter(f).length}</span></button>`
    ).join("");
    w.querySelectorAll("#tb button").forEach((b) => {
      b.onclick = () => { tab = b.dataset.k; draw(); };
    });

    const f = T.find((t) => t[0] === tab)[2];
    const l = items.filter(f);
    w.querySelector("#ls").innerHTML = l.length
      ? l.map((x) =>
          `<div class="r">
            <div class="r-main">
              <div class="r-title">${esc(x.ref)} ${pill(x.status)}</div>
              <div class="r-meta">${esc(CATS[x.activityType] || x.activityType)} · ${fmt(x.serverTimestamp)} · GPS ±${Math.round(x.gpsAccuracy)} m</div>
            </div>
            <div class="r-actions"><button class="a sm" data-i="${x.id}">View details</button></div>
          </div>`
        ).join("")
      : `<div class="empty-state">
          <span class="empty-icon">${ICONS.evidence}</span>
          <b>No reports in this view</b>
          <p>${tab === "ALL" ? "Capture a live photo with GPS to submit your first pollution report." : "Try switching to another filter tab above."}</p>
          ${tab === "ALL" ? `<a class="b" href="#lpnew">${ICONS.camera} Submit your first report</a>` : ""}
        </div>`;

    w.querySelectorAll("#ls button[data-i]").forEach((b) => {
      b.onclick = () => run(async () => {
        const x = (await api("/liveproof/" + b.dataset.i)).evidence;
        const d = lpDetail(x, false);
        const s = w.querySelector("#dt");
        s.innerHTML = d.h;
        d.init();
        s.scrollIntoView({ behavior: "smooth" });
      });
    });
  };

  draw();
  return w;
};

routes.lpnew = async () => {
  const cfg = await api("/liveproof/config");
  const MAXA = cfg.maxAccuracyM;
  const name = U.profile?.fullName || "Member";

  let stream = null;
  let facing = "environment";
  let live = null;
  let fix = null;
  let locked = false;
  let orig = null;
  let origBlob = null;
  let evBlob = null;
  let evUrl = null;
  let capAt = null;
  let wid = null;
  let map;
  let mk;
  let circ;
  let busy = false;
  let key = crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2);

  const stopStream = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  const stopGPS = () => { if (wid != null) { navigator.geolocation?.clearWatch(wid); wid = null; } };
  const stopAll = () => { stopStream(); stopGPS(); };
  addEventListener("hashchange", stopAll, { once: true });
  addEventListener("pagehide", stopAll, { once: true });

  const e = H(
    `<div>
      <div class="c">
        <h2>Submit a Live Report</h2>
        <p class="sub">Use your camera and live GPS location to capture fresh pollution evidence.</p>
        <div class="steps" id="sp">
          <div class="stp">01 Capture</div>
          <div class="stp">02 Locate</div>
          <div class="stp">03 Submit</div>
        </div>
        <div class="row2">
          <div>
            <label for="cat">Waste category</label>
            <select id="cat">${Object.entries(CATS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
          </div>
          <div>
            <label for="desc">Short note (optional)</label>
            <input id="desc" type="text" maxlength="1000" placeholder="Landmark or extra details">
          </div>
        </div>
      </div>

      <div class="lp-grid">
        <div class="c">
          <h3 style="margin-top:0">Live Camera</h3>
          ${isSecureContext ? "" : `<div class="err">Camera and GPS require HTTPS (or localhost). Open this site over HTTPS.</div>`}
          <div class="cam">
            <video id="vid" playsinline muted autoplay hidden></video>
            <img id="shot" alt="Captured evidence" hidden>
            <span class="live" id="live" hidden>LIVE</span>
            <div class="ph" id="ph">
              <span class="ic">${ICONS.camera}</span>
              <p>Open the live camera to capture evidence. Gallery photos are not accepted.</p>
            </div>
          </div>
          <div class="err" id="ce" hidden></div>
          <div class="bar" id="b0"><button id="open">${ICONS.camera} Open live camera</button></div>
          <div class="bar" id="b1" hidden>
            <button class="a" id="flip">${ICONS.flip} Switch</button>
            <button class="shutter" id="snap" aria-label="Capture photo"></button>
            <button class="a" id="shut">${ICONS.x} Close</button>
          </div>
          <div class="bar" id="b2" hidden><button class="a" id="retake">${ICONS.refresh} Retake photo</button></div>
        </div>

        <div>
          <div class="c">
            <div class="gps">
              <div class="gps-head">
                <h4>LIVE GPS LOCATION</h4>
                <div id="gst" class="chip wait">Acquiring GPS…</div>
              </div>
              <dl class="kv">
                <dt>Latitude</dt><dd id="la">Waiting…</dd>
                <dt>Longitude</dt><dd id="lo">Waiting…</dd>
                <dt>Accuracy</dt><dd id="ac">Waiting…</dd>
                <dt>Acquired</dt><dd id="tt">Waiting…</dd>
                <dt>Status</dt><dd id="vs">Waiting for GPS signal</dd>
              </dl>
              <button class="a sm" id="rl">${ICONS.refresh} Retry location</button>
            </div>
            <div id="map" style="height:260px"></div>
            <p style="margin:8px 0 0"><small>Allowed accuracy: ±${MAXA} m. GPS is recorded as evidence for review.</small></p>
          </div>

          <div class="c" id="ev" hidden>
            <h3 style="margin-top:0">Ready to Submit</h3>
            <img id="evi" alt="Stamped report preview" style="width:100%;border-radius:12px;margin-bottom:12px">
            <button class="big" id="sub" disabled>${ICONS.send} Submit live report</button>
            <p style="margin:8px 0 0;text-align:center"><small id="why"></small></p>
          </div>
        </div>
      </div>
      <div id="mo"></div>
    </div>`,
    {
      "#open": () => openCam(),
      "#flip": async () => { facing = facing === "environment" ? "user" : "environment"; await openCam(); },
      "#shut": () => closeCam(),
      "#snap": () => snap(),
      "#retake": async () => { reset(); await openCam(); },
      "#rl": () => retryLoc(),
      "#sub": () => confirmSubmit(),
    }
  );

  const q = (s) => e.querySelector(s);
  const show = (s, v) => { q(s).hidden = !v; };
  const cur = () => (locked ? fix : live);
  const okAcc = (f) => f && f.acc <= MAXA;

  function ui() {
    const f = cur();
    const photo = !!evBlob;
    [photo, !!f, photo && okAcc(f)].forEach((v, i) => {
      q("#sp").children[i].className = "stp" + (v ? " on" : "");
    });
    const g = q("#gst");
    if (f) {
      g.className = "chip " + (okAcc(f) ? "ok" : "wait");
      g.textContent = okAcc(f) ? "GPS Connected" : "Low accuracy";
      q("#la").textContent = f.lat.toFixed(6);
      q("#lo").textContent = f.lng.toFixed(6);
      q("#ac").textContent = "±" + Math.round(f.acc) + " m";
      q("#tt").textContent = fmt(f.ts);
      q("#vs").textContent = okAcc(f) ? "Location acquired" : `Accuracy is worse than ±${MAXA} m. Move to open sky and tap Retry location.`;
      if (map) {
        mk ? mk.setLatLng([f.lat, f.lng]) : (mk = L.circleMarker([f.lat, f.lng], { radius: 9, color: "#fff", weight: 2, fillColor: "#dc2626", fillOpacity: 1 }).addTo(map));
        circ && map.removeLayer(circ);
        circ = L.circle([f.lat, f.lng], { radius: Math.max(f.acc, 8), color: "#dc2626", weight: 2, fillColor: "#dc2626", fillOpacity: 0.15 }).addTo(map);
        if (!map._z || locked) { map.setView([f.lat, f.lng], 17); map._z = 1; }
      }
    }
    const b = q("#sub");
    const why = !photo ? "Capture a live photo first." : !f ? "Waiting for GPS location." : !okAcc(f) ? `GPS accuracy ±${Math.round(f.acc)} m is above the ±${MAXA} m limit.` : "";
    b.disabled = !!why || busy;
    q("#why").textContent = why;
  }

  function startWatch() {
    if (!navigator.geolocation) {
      q("#gst").className = "chip bad";
      q("#gst").textContent = "GPS unavailable";
      q("#vs").textContent = "This device does not support location.";
      return;
    }
    if (wid != null) return;
    wid = navigator.geolocation.watchPosition(
      (p) => { live = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, ts: Date.now() }; ui(); },
      (er) => {
        live = null;
        const g = q("#gst");
        g.className = "chip bad";
        g.textContent = er.code === 1 ? "Permission denied" : "GPS unavailable";
        q("#vs").textContent = er.code === 1
          ? "Allow precise location for this site in browser settings, then tap Retry location."
          : "Could not read GPS. Go outdoors and tap Retry location.";
        ui();
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
  }

  async function retryLoc() {
    stopGPS();
    q("#gst").className = "chip wait";
    q("#gst").textContent = "Acquiring GPS…";
    const f = await bestFix(10000, MAXA);
    if (f) {
      if (locked) { fix = f; await stamp(); }
      else live = f;
      startWatch();
    } else {
      const g = q("#gst");
      g.className = "chip bad";
      g.textContent = bestFix.err === 1 ? "Permission denied" : "GPS unavailable";
      q("#vs").textContent = bestFix.err === 1
        ? "Allow precise location for this site in browser settings."
        : "Could not get a GPS fix. Try outdoors.";
    }
    ui();
  }

  async function openCam() {
    q("#ce").hidden = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      q("#ce").hidden = false;
      q("#ce").textContent = "Live camera is not available here. Use HTTPS or localhost in a browser with camera support.";
      return;
    }
    stopStream();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
    } catch (x) {
      const c = q("#ce");
      c.hidden = false;
      c.textContent = x.name === "NotAllowedError"
        ? "Camera permission denied. Allow Camera in browser settings, then tap Open live camera."
        : x.name === "NotFoundError"
          ? "No camera was found on this device."
          : "The camera could not be started. Close other apps using it and try again.";
      return;
    }
    const v = q("#vid");
    v.srcObject = stream;
    await v.play().catch(() => {});
    v.style.transform = facing === "user" ? "scaleX(-1)" : "";
    ["#vid", "#live"].forEach((s) => show(s, 1));
    ["#shot", "#ph", "#b0", "#b2"].forEach((s) => show(s, 0));
    show("#b1", 1);
    startWatch();
  }

  function closeCam() {
    stopStream();
    ["#vid", "#live", "#b1"].forEach((s) => show(s, 0));
    show("#b0", !evBlob);
    show("#ph", !evBlob);
    show("#shot", !!evBlob);
    show("#b2", !!evBlob);
  }

  function reset() {
    stopStream();
    orig = origBlob = evBlob = null;
    locked = false;
    fix = null;
    capAt = null;
    key = crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2);
    show("#ev", 0);
    show("#shot", 0);
    startWatch();
    ui();
  }

  const stamp = () => new Promise((r) => {
    const w = orig.width;
    const h = orig.height;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d");
    x.drawImage(orig, 0, 0);
    const d = capAt;
    const Ls = [
      "THAMIRABARANI GUARDIAN",
      "LIVE FIELD EVIDENCE",
      "Reporter: " + name,
      "Date: " + d.toLocaleDateString(),
      "Time: " + d.toLocaleTimeString(),
      "Latitude: " + (fix ? fix.lat.toFixed(6) : "unavailable"),
      "Longitude: " + (fix ? fix.lng.toFixed(6) : "unavailable"),
      "GPS Accuracy: " + (fix ? Math.round(fix.acc) + " meters" : "unavailable"),
    ];
    const fs = Math.max(12, Math.round(w / 52));
    const lh = fs * 1.45;
    const pw = Math.min(w, fs * 19);
    const ph = lh * Ls.length + fs;
    x.fillStyle = "rgba(15,61,48,.82)";
    x.fillRect(0, h - ph, pw, ph);
    x.fillStyle = "#D5AC60";
    x.fillRect(0, h - ph, fs * 0.3, ph);
    x.textBaseline = "top";
    Ls.forEach((t, i) => {
      x.fillStyle = i < 2 ? "#D5AC60" : "#fff";
      x.font = `${i < 2 ? 700 : 500} ${fs}px sans-serif`;
      x.fillText(t, fs * 0.8, h - ph + fs * 0.5 + i * lh, pw - fs);
    });
    c.toBlob((b) => {
      evBlob = b;
      if (evUrl) URL.revokeObjectURL(evUrl);
      evUrl = URL.createObjectURL(b);
      q("#shot").src = evUrl;
      q("#evi").src = evUrl;
      show("#ev", 1);
      r();
    }, "image/jpeg", 0.88);
  });

  async function snap() {
    const v = q("#vid");
    if (!v.videoWidth) throw new Error("Camera is not ready yet");
    const sb = q("#snap");
    sb.disabled = true;
    try {
      const sc = Math.min(1, 1280 / v.videoWidth);
      const c = document.createElement("canvas");
      c.width = Math.round(v.videoWidth * sc);
      c.height = Math.round(v.videoHeight * sc);
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      orig = c;
      capAt = new Date();
      origBlob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
      if (!origBlob) throw new Error("Could not capture the photo");
      q("#gst").className = "chip wait";
      q("#gst").textContent = "Locking precise GPS…";
      const f = (await bestFix(9000, MAXA)) || (live && Date.now() - live.ts < 30000 ? live : null);
      fix = f;
      locked = !!f;
      await stamp();
      closeCam();
      show("#ph", 0);
      show("#shot", 1);
      show("#b2", 1);
      ui();
      if (!f) toast("Photo captured, but GPS is missing. Tap Retry location.");
      else if (!okAcc(f)) toast(`GPS accuracy ±${Math.round(f.acc)} m is too low. Move to open sky and tap Retry location.`);
      else toast("Live photo captured and location locked");
    } finally {
      sb.disabled = false;
    }
  }

  function confirmSubmit() {
    const f = fix;
    const m = q("#mo");
    if (!evBlob || !origBlob || !f || !okAcc(f)) {
      toast("Capture a live photo and acquire valid GPS before submitting");
      return;
    }
    m.innerHTML = `<div class="modal"><div>
      <h3 style="margin-top:0">Confirm Live Report</h3>
      <img src="${evUrl}" alt="Evidence preview" style="width:100%;border-radius:12px;margin-bottom:10px">
      <dl class="kv">
        <dt>Reporter</dt><dd>${esc(name)}</dd>
        <dt>Category</dt><dd>${esc(CATS[q("#cat").value])}</dd>
        <dt>Captured</dt><dd>${fmt(capAt)}</dd>
        <dt>Latitude</dt><dd>${f.lat.toFixed(6)}</dd>
        <dt>Longitude</dt><dd>${f.lng.toFixed(6)}</dd>
        <dt>Accuracy</dt><dd>±${Math.round(f.acc)} m</dd>
      </dl>
      <div class="bar">
        <button type="button" class="a" id="no">Cancel</button>
        <button type="button" id="yes">${ICONS.check} Confirm &amp; submit</button>
      </div>
    </div></div>`;
    m.querySelector("#no").onclick = () => { m.innerHTML = ""; };
    m.querySelector("#yes").onclick = async () => {
      const yes = m.querySelector("#yes");
      const no = m.querySelector("#no");
      yes.disabled = true;
      no.disabled = true;
      yes.textContent = "Submitting…";
      try {
        await submit();
        m.innerHTML = "";
      } catch (x) {
        const message = x.message + (x.data?.fields ? ": " + Object.values(x.data.fields).flat().join(", ") : "");
        let err = m.querySelector("#submitError");
        if (!err) {
          err = document.createElement("p");
          err.id = "submitError";
          err.className = "err";
          m.querySelector(".modal > div").insertBefore(err, m.querySelector(".bar"));
        }
        err.textContent = message;
        yes.disabled = false;
        no.disabled = false;
        yes.textContent = "Retry submission";
      }
    };
  }

  async function submit() {
    if (busy) return;
    if (!evBlob || !origBlob) throw new Error("Capture a live photo first");
    if (!fix || !okAcc(fix)) throw new Error("A valid GPS location within the accuracy limit is required");
    if (!navigator.onLine) throw new Error("You are offline. Reconnect and submit again. Your capture is kept.");
    busy = true;
    ui();
    const fd = new FormData();
    fd.append("original", origBlob, "original.jpg");
    fd.append("evidence", evBlob, "evidence.jpg");
    fd.append("latitude", fix.lat);
    fd.append("longitude", fix.lng);
    fd.append("accuracy", fix.acc);
    fd.append("capturedAt", capAt.toISOString());
    fd.append("activityType", q("#cat").value);
    fd.append("clientKey", key);
    if (q("#desc").value.trim()) fd.append("description", q("#desc").value.trim());
    try {
      const r = await api("/liveproof", { body: fd });
      stopAll();
      const x = r.evidence;
      e.replaceChildren(
        H(
          `<div class="c success-card">
            <span class="success-icon">${ICONS.check}</span>
            <h2>Report Submitted!</h2>
            <p class="sub">Your live evidence is now awaiting administrator verification.</p>
            <div class="chip ok" style="font-size:14.5px;padding:7px 14px;margin-bottom:10px">Reference ${esc(x.ref)}</div>
            <p><small>Received by server: ${fmt(x.serverTimestamp)}</small></p>
            <div class="bar" style="max-width:460px;margin:18px auto 0">
              <button id="my">${ICONS.evidence} View My Evidence</button>
              <button class="a" id="an">${ICONS.camera} Submit Another</button>
            </div>
          </div>`,
          {
            "#my": () => go("liveproof"),
            "#an": () => { render(); },
          }
        )
      );
    } catch (x) {
      if (x instanceof TypeError) throw new Error("Network error. Your capture is kept. Check your connection and submit again.");
      throw x;
    } finally {
      busy = false;
    }
  }

  setTimeout(() => {
    map = L.map("map").setView([8.7, 77.7], 9);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(map);
    startWatch();
    ui();
  });

  return e;
};

routes.lpadmin = async () => {
  if (U.role !== "ADMINISTRATOR") throw new Error("Administrators only");
  let tab = "evidence";
  const w = H(
    `<div>
      <div class="c">
        <div class="card-head">
          <div>
            <h2>Review Reports</h2>
            <p class="sub">Verify or reject submitted live evidence and pollution reports.</p>
          </div>
        </div>
        <div class="tabs" id="adTabs">
          <button class="tab-btn on" data-t="evidence">Live Evidence <span id="cEv">0</span></button>
          <button class="tab-btn" data-t="reports">Submitted Reports <span id="cRp">0</span></button>
          <button class="tab-btn" data-t="history">Review History <span id="cHs">0</span></button>
        </div>
        <div id="pEvidence"></div>
        <div id="pReports" hidden></div>
        <div id="pHistory" hidden></div>
      </div>
      <div id="evidenceDetail"></div>
    </div>`
  );

  w.querySelectorAll("#adTabs button").forEach((b) => {
    b.onclick = () => {
      tab = b.dataset.t;
      w.querySelectorAll("#adTabs button").forEach((x) => x.classList.toggle("on", x.dataset.t === tab));
      w.querySelector("#pEvidence").hidden = tab !== "evidence";
      w.querySelector("#pReports").hidden = tab !== "reports";
      w.querySelector("#pHistory").hidden = tab !== "history";
      if (tab !== "evidence") w.querySelector("#evidenceDetail").innerHTML = "";
    };
  });

  async function load() {
    const [{ items: reports }, { items: evidence }, { items: history }] = await Promise.all([
      api("/admin/reports"),
      api("/liveproof/admin"),
      api("/admin/reports/review-history"),
    ]);

    const submitted = reports.filter((r) => ["SUBMITTED", "UNDER_VERIFICATION"].includes(r.status));
    const pending = evidence.filter((x) => ["SUBMITTED", "UNDER_REVIEW"].includes(x.status));

    w.querySelector("#cEv").textContent = pending.length;
    w.querySelector("#cRp").textContent = submitted.length;
    w.querySelector("#cHs").textContent = history.length;

    w.querySelector("#pEvidence").innerHTML = pending.length
      ? pending.map((x) =>
          `<div class="r">
            <div class="r-main">
              <div class="r-title">${esc(x.ref)} ${pill(x.status)}</div>
              <div class="r-meta">${esc(x.volunteer?.name || "Member")} · ${esc(CATS[x.activityType] || x.activityType)} · ${fmt(x.serverTimestamp)} · GPS ±${Math.round(x.gpsAccuracy)} m</div>
            </div>
            <div class="r-actions"><button class="a sm evdetail" data-i="${x.id}">Review details</button></div>
          </div>`
        ).join("")
      : `<div class="empty-state"><span class="empty-icon">${ICONS.check}</span><b>All caught up</b><p>No live evidence submissions are waiting for review.</p></div>`;

    w.querySelectorAll(".evdetail").forEach((b) => {
      b.onclick = () => {
        const x = pending.find((e) => e.id === b.dataset.i);
        const d = lpDetail(x, true);
        const slot = w.querySelector("#evidenceDetail");
        slot.innerHTML = d.h;
        d.init();
        slot.querySelectorAll("[data-s]").forEach((action) => {
          action.onclick = () => run(async () => {
            const status = action.dataset.s;
            const remarks = slot.querySelector("#rm")?.value;
            if (status === "REJECTED" && !remarks?.trim()) throw new Error("Add remarks before rejecting evidence");
            await api(`/liveproof/${x.id}/review`, { method: "PATCH", body: { status, remarks } });
            toast(`Evidence ${status.toLowerCase().replace("_", " ")}`);
            slot.innerHTML = "";
            await load();
          });
        });
        slot.scrollIntoView({ behavior: "smooth", block: "start" });
      };
    });

    w.querySelector("#pReports").innerHTML = submitted.length
      ? submitted.map((r) =>
          `<div class="r">
            <div class="r-main">
              <div class="r-title">${esc(r.description || CATS[r.category] + " report")}</div>
              <div class="r-meta">${esc(r.reporter.profile?.fullName || r.reporter.email)} · ${esc(CATS[r.category])} · ${new Date(r.createdAt).toLocaleString()} · ${r.location.latitude.toFixed(5)}, ${r.location.longitude.toFixed(5)}</div>
              ${r.photoUrls?.length ? `<div style="margin-top:4px"><a target="_blank" href="/api/reports/${encodeURIComponent(r.id)}/photo/0">View submitted photo</a></div>` : ""}
            </div>
            <div class="r-actions">
              <button class="ok-btn sm rv" data-i="${r.id}" data-s="VERIFIED">${ICONS.check} Verify</button>
              <button class="a sm rv" data-i="${r.id}" data-s="CLOSED">${ICONS.x} Reject</button>
            </div>
          </div>`
        ).join("")
      : `<div class="empty-state"><span class="empty-icon">${ICONS.check}</span><b>No submitted reports</b><p>All pollution reports have been reviewed.</p></div>`;

    w.querySelectorAll(".rv").forEach((b) => {
      b.onclick = () => run(async () => {
        const status = b.dataset.s;
        await api(`/reports/${b.dataset.i}/status`, { method: "PATCH", body: { status } });
        toast(status === "VERIFIED" ? "Report verified" : "Report rejected");
        await load();
      });
    });

    w.querySelector("#pHistory").innerHTML = history.length
      ? history.map((h) => {
          const status = h.meta?.status || "Updated";
          const accepted = status === "VERIFIED";
          const rejected = ["REJECTED", "CLOSED"].includes(status);
          const result = accepted ? "Accepted" : rejected ? "Rejected" : status.replace(/_/g, " ");
          const report = reports.find((r) => r.id === h.entityId);
          const live = evidence.find((x) => x.id === h.entityId);
          const subject = report ? (report.description || `${CATS[report.category]} report`) : live ? `Live evidence ${live.ref}` : `Report ${h.entityId}`;
          return `<div class="r">
            <div class="r-main">
              <div class="r-title"><span class="chip ${accepted ? "ok" : rejected ? "bad" : "wait"}">${esc(result)}</span> ${esc(subject)}</div>
              <div class="r-meta">${esc(h.actor?.email || "Administrator")} · ${new Date(h.createdAt).toLocaleString()}</div>
            </div>
          </div>`;
        }).join("")
      : `<div class="empty-state"><span class="empty-icon">${ICONS.inbox}</span><b>No review history yet</b><p>Verified and rejected decisions from the last 15 days appear here.</p></div>`;
  }

  await load();
  return w;
};
