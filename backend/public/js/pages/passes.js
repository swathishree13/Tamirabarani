/* Entry Pass, Certificate Application & Pass/Certificate Admin (Google Apps Script backend) */
(function () {
  const PASS_API_URL = "https://script.google.com/macros/s/AKfycbzalIRpgy1bvHcsWHGXQfCC2SWUVw9dDMHYfE-UrgS2Bx6WYJhVWkoamlO4hLwnKuha/exec";

  async function passApi(data) {
    // text/plain avoids CORS preflight, which Google Apps Script cannot answer
    const res = await fetch(PASS_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(data),
    });
    const out = await res.json();
    if (!out.ok) throw new Error(out.error || "Request failed");
    return out;
  }

  async function toJpegBase64(file) {
    const img = await createImageBitmap(file).catch(() => {
      throw new Error(t("passPhotoErr"));
    });
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.82).split(",")[1];
  }

  function renderPersonForm(type) {
    const isPass = type === "pass";
    const user = App.user;
    const defaultName = user?.profile?.fullName || "";
    const defaultEmail = user?.email || "";
    const defaultMobile = (user?.profile?.mobile || "").replace(/\D/g, "").slice(-10);
    const defaultPlace = user?.profile?.district || "";

    const el = H(`
      <section class="c pass-form-card">
        <div class="card-head">
          <div>
            <h2>${esc(isPass ? t("passTitle") : t("certTitle"))}</h2>
            <p class="sub">${esc(isPass ? t("passSub") : t("certSub"))}</p>
          </div>
          <span class="pass-head-ic">${isPass ? ICONS.pass : ICONS.cert}</span>
        </div>

        <form id="pfForm">
          <label for="pfName">${esc(t("pfName"))}</label>
          <input id="pfName" name="name" type="text" maxlength="100" value="${esc(defaultName)}" required>

          <div class="row2">
            <div>
              <label for="pfMobile">${esc(t("pfMobile"))}</label>
              <input id="pfMobile" name="mobile" type="tel" inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}" title="${esc(t("pfMobileTitle"))}" value="${esc(defaultMobile)}" placeholder="9876543210" required>
            </div>
            <div>
              <label for="pfEmail">${esc(t("pfEmail"))}</label>
              <input id="pfEmail" name="email" type="email" inputmode="email" maxlength="100" value="${esc(defaultEmail)}" required>
            </div>
          </div>

          <label for="pfCollege">${esc(t("pfCollege"))}</label>
          <input id="pfCollege" name="college" type="text" maxlength="100" required>

          <div class="row2">
            <div>
              <label for="pfPlace">${esc(t("pfPlace"))}</label>
              <input id="pfPlace" name="place" type="text" maxlength="100" value="${esc(defaultPlace)}" required>
            </div>
            <div>
              <label for="pfGroup">${esc(t("pfGroup"))}</label>
              <input id="pfGroup" name="group" type="text" maxlength="100" required>
            </div>
          </div>

          ${!isPass ? `
            <label for="pfProof">${esc(t("pfProof"))}</label>
            <input id="pfProof" name="proof" type="file" accept="image/*" required>
          ` : ""}

          <fieldset class="radio-group">
            <legend>${esc(isPass ? t("pfAvailQ") : t("pfPartQ"))}</legend>
            <div class="radio-row">
              <label class="radio-pill"><input type="radio" name="${isPass ? "available" : "participated"}" value="Yes" required><span>${esc(t("pfYes"))}</span></label>
              <label class="radio-pill"><input type="radio" name="${isPass ? "available" : "participated"}" value="No" required><span>${esc(t("pfNo"))}</span></label>
            </div>
          </fieldset>

          <button type="submit" class="big" id="pfSubmit">
            ${isPass ? ICONS.pass : ICONS.send}
            <span>${esc(isPass ? t("passBtn") : t("certBtn"))}</span>
          </button>
        </form>

        <div id="pfResult" role="status" aria-live="polite" hidden></div>
      </section>
    `);

    const form = el.querySelector("#pfForm");
    const submitBtn = el.querySelector("#pfSubmit");
    const resBox = el.querySelector("#pfResult");

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      submitBtn.disabled = true;
      resBox.hidden = false;
      resBox.className = "pass-result info";
      resBox.textContent = t("pfSending");

      try {
        if (!isPass && data.proof && data.proof.size > 0) {
          data.image = await toJpegBase64(data.proof);
        }
        delete data.proof;
        const out = await passApi({ ...data, action: type });
        resBox.className = "pass-result ok";
        resBox.replaceChildren();
        const p = document.createElement("p");
        p.style.margin = "0";
        p.textContent = out.message;
        resBox.append(p);
        if (out.file) {
          const a = document.createElement("a");
          a.className = "b sm";
          a.style.marginTop = "10px";
          a.href = "data:application/pdf;base64," + out.file;
          a.download = out.fileName || "entry-pass.pdf";
          a.innerHTML = `${ICONS.download} <span>${esc(t("passDownload"))}</span>`;
          resBox.append(a);
        }
        form.reset();
        toast(isPass ? t("passDone") : t("certDone"));
      } catch (err) {
        resBox.className = "pass-result err";
        resBox.textContent = err.message || t("netErr");
      } finally {
        submitBtn.disabled = false;
      }
    };

    return el;
  }

  App.routes.pass = () => renderPersonForm("pass");
  App.routes.cert = () => renderPersonForm("apply");

  App.routes["pass-admin"] = () => {
    if (App.user?.role !== "ADMINISTRATOR") throw new Error("Administrators only");
    const HIDDEN = ["_row", "Image File ID", "Image Link"];
    let password = "";
    let data = null;
    let tab = "certificates";
    let search = "";
    let busy = false;

    const wrap = H(`<section></section>`);

    function renderLogin(msg = "") {
      wrap.innerHTML = `
        <div class="c pass-form-card">
          <div class="card-head">
            <div>
              <h2>${esc(t("paTitle"))}</h2>
              <p class="sub">${esc(t("paLoginSub"))}</p>
            </div>
            <span class="pass-head-ic">${ICONS.shield}</span>
          </div>
          <form id="paLogin">
            <label for="paPw">${esc(t("pwLabel"))}</label>
            <input id="paPw" type="password" required placeholder="${esc(t("pwPh"))}">
            <button type="submit" class="big" ${busy ? "disabled" : ""}>${ICONS.shield} ${esc(t("signInBtn"))}</button>
          </form>
          ${msg ? `<div class="err" role="alert">${esc(msg)}</div>` : ""}
        </div>`;
      wrap.querySelector("#paLogin").onsubmit = async (ev) => {
        ev.preventDefault();
        password = wrap.querySelector("#paPw").value;
        await exec(async () => {
          data = await passApi({ action: "list", password });
          return "";
        });
      };
    }

    async function exec(task) {
      busy = true;
      if (data) renderDash(t("loading"));
      try {
        const msg = (await task()) || "";
        if (data) renderDash(msg);
        else renderLogin(msg);
      } catch (err) {
        if (data) renderDash(err.message);
        else renderLogin(err.message);
      } finally {
        busy = false;
      }
    }

    function downloadCsv(cols, rows) {
      const q = (v) => '"' + String(v ?? "").replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"';
      const csv = [cols, ...rows.map((r) => cols.map((k) => r[k]))].map((line) => line.map(q).join(",")).join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" }));
      a.download = tab + ".csv";
      a.click();
    }

    function renderDash(msg = "") {
      const list = data[tab] || [];
      const cols = Object.keys(list[0] || {}).filter((k) => !HIDDEN.includes(k));
      const rows = list.filter((r) => Object.values(r).join(" ").toLowerCase().includes(search.toLowerCase()));

      wrap.innerHTML = `
        <div class="c">
          <div class="card-head">
            <h2>${esc(t("paTitle"))}</h2>
            <div class="r-actions">
              <button type="button" class="a sm" id="paRefresh" ${busy ? "disabled" : ""}>${ICONS.refresh} ${esc(t("paRefresh"))}</button>
              <button type="button" class="sm" id="paExcel">${ICONS.download} ${esc(t("paExcel"))}</button>
            </div>
          </div>

          <div class="tabs" role="tablist">
            <button type="button" class="tab-btn ${tab === "certificates" ? "on" : ""}" id="tabCerts">${esc(t("paCertsTab"))} <span class="cnt">${(data.certificates || []).length}</span></button>
            <button type="button" class="tab-btn ${tab === "passes" ? "on" : ""}" id="tabPasses">${esc(t("paPassesTab"))} <span class="cnt">${(data.passes || []).length}</span></button>
          </div>

          <div class="search-wrap">
            ${ICONS.search}
            <input id="paSearch" type="search" value="${esc(search)}" placeholder="${esc(t("paSearchPh"))}">
          </div>

          ${msg ? `<div class="pass-result info" style="margin-bottom:12px">${esc(msg)}</div>` : ""}

          <div class="table-scroll">
            ${rows.length ? `
              <table class="data-table">
                <thead>
                  <tr>
                    ${cols.map((c) => `<th>${esc(c)}</th>`).join("")}
                    ${tab === "certificates" ? `<th>${esc(t("paAction"))}</th>` : ""}
                  </tr>
                </thead>
                <tbody>
                  ${rows.map((r, i) => `
                    <tr>
                      ${cols.map((c) => `<td>${esc(r[c])}</td>`).join("")}
                      ${tab === "certificates" ? `
                        <td class="td-actions">
                          <button type="button" class="a sm pa-view" data-i="${i}" ${busy ? "disabled" : ""}>${esc(t("paViewPhoto"))}</button>
                          ${r.Status === "APPROVED"
                            ? `<button type="button" class="sm pa-decide" data-i="${i}" data-d="APPROVE" ${busy ? "disabled" : ""}>${esc(t("paResend"))}</button>`
                            : `<button type="button" class="ok-btn sm pa-decide" data-i="${i}" data-d="APPROVE" ${busy ? "disabled" : ""}>${esc(t("admVerifyBtn"))}</button>
                               <button type="button" class="dng sm pa-decide" data-i="${i}" data-d="REJECT" ${busy ? "disabled" : ""}>${esc(t("admRejectBtn"))}</button>`}
                        </td>` : ""}
                    </tr>`).join("")}
                </tbody>
              </table>
            ` : `<div class="empty-state"><span class="empty-icon">${ICONS.inbox}</span><b>${esc(t("paEmpty"))}</b></div>`}
          </div>
        </div>`;

      wrap.querySelector("#tabCerts").onclick = () => { tab = "certificates"; renderDash(); };
      wrap.querySelector("#tabPasses").onclick = () => { tab = "passes"; renderDash(); };
      wrap.querySelector("#paSearch").oninput = (ev) => {
        search = ev.target.value;
        const pos = ev.target.selectionStart;
        renderDash();
        const inp = wrap.querySelector("#paSearch");
        inp.focus();
        inp.setSelectionRange(pos, pos);
      };
      wrap.querySelector("#paRefresh").onclick = () => exec(async () => {
        data = await passApi({ action: "list", password });
        return "";
      });
      wrap.querySelector("#paExcel").onclick = () => {
        if (!cols.length || !rows.length) return toast(t("paEmpty"));
        downloadCsv(cols, rows);
      };
      wrap.querySelectorAll(".pa-view").forEach((btn) => {
        btn.onclick = () => {
          const row = rows[Number(btn.dataset.i)];
          exec(async () => {
            const out = await passApi({ action: "image", password, id: row["App ID"] });
            openLightbox("data:image/jpeg;base64," + out.image, `${row["App ID"]} · ${row.Name}`);
            return "";
          });
        };
      });
      wrap.querySelectorAll(".pa-decide").forEach((btn) => {
        btn.onclick = () => {
          const row = rows[Number(btn.dataset.i)];
          const decision = btn.dataset.d;
          const label = decision === "APPROVE" ? "Approve and email" : "Reject";
          if (!confirm(`${label} ${row.Name}?`)) return;
          exec(async () => {
            const out = await passApi({ action: "decide", password, id: row["App ID"], decision });
            data = await passApi({ action: "list", password });
            return out.message;
          });
        };
      });
    }

    renderLogin();
    return wrap;
  };
})();
