/* ==========================================================
   reports.js  -  Submit a report page + My Reports & Claims
   ========================================================== */

const STATUS_TEXT = {
  pending: "Waiting for officer review",
  approved: "Approved & public",
  rejected: "Not accepted",
  resolved: "Resolved",
  collected: "Collected",
};

/* ---------------- Submit a report ---------------- */
function initSubmitForm() {
  const form = document.getElementById("reportForm");
  if (!form) return;

  form.elements.date.max = new Date().toISOString().slice(0, 10);

  // "submit-report.html#found" preselects Found
  const setType = (t) => {
    form.querySelector(`input[name="type"][value="${t}"]`).checked = true;
  };
  if (location.hash === "#found") setType("found");
  window.addEventListener("hashchange", () => location.hash === "#found" && setType("found"));

  const preview = document.getElementById("photoPreview");
  form.elements.photo.addEventListener("change", async () => {
    preview.innerHTML = "";
    const file = form.elements.photo.files[0];
    if (!file) return;
    try {
      const blob = await readPhoto(file);
      preview.innerHTML = `<img src="${URL.createObjectURL(blob)}" alt="Photo preview" />`;
    } catch (e) {
      toast(e.message, "warn");
      form.elements.photo.value = "";
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = form.querySelector(".form-error");
    err.textContent = "";
    const f = new FormData(form);
    const user = Store.currentUser();
    if (!user) return (err.textContent = "Please sign in first.");

    const data = {
      type: f.get("type"),
      name: (f.get("name") || "").trim(),
      category: f.get("category"),
      description: (f.get("description") || "").trim(),
      date: f.get("date"),
      location: (f.get("location") || "").trim(),
      contact: (f.get("contact") || "").trim(),
    };
    if (!data.name) return (err.textContent = "Item name is required.");
    if (!data.category) return (err.textContent = "Please choose a category.");
    if (data.description.length < 10) return (err.textContent = "Please add a short description (at least 10 characters).");
    if (!data.date) return (err.textContent = "Please choose the date.");
    if (!data.location) return (err.textContent = "Please add the location.");

    const submitBtn = form.querySelector("button[type=submit]");
    let report;
    submitBtn.disabled = true;
    try {
      const photoBlob = await readPhoto(form.elements.photo.files[0]);
      report = await Store.addReport({ ...data, photoBlob });
    } catch (ex) {
      submitBtn.disabled = false;
      return (err.textContent = ex.message);
    }
    submitBtn.disabled = false;
    form.reset();
    document.getElementById("photoPreview").innerHTML = "";
    const done = document.getElementById("submitDone");
    done.hidden = false;
    done.innerHTML = `
      <h3>Report sent for review</h3>
      <p>Your reference is <strong>${esc(report.ref)}</strong>. An officer will check it for duplicates and fraud before it appears in public search.</p>
      <div class="btn-row">
        <a class="btn btn-primary" href="my-reports.html">View my reports</a>
        <button class="btn btn-ghost" data-again>Submit another</button>
      </div>`;
    done.querySelector("[data-again]").onclick = () => {
      done.hidden = true;
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    done.scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

/* ---------------- My Reports & Claims ---------------- */
function initMyReports() {
  const root = document.getElementById("myReports");
  if (!root) return;
  const user = Store.currentUser();
  if (!user) return;

  const draw = () => {
    const reports = Store.getReports().filter((r) => r.userId === user.id);
    const claims = Store.getClaims().filter((c) => c.userId === user.id);

    const reportHtml = reports.length
      ? reports.map((r) => {
          const matches = r.status === "approved" ? Store.matchesFor(r) : [];
          return `
          <article class="row-card">
            <div class="row-main">
              <div class="row-title">
                <span class="chip chip-${r.type}">${r.type === "lost" ? "Lost" : "Found"}</span>
                <h4>${esc(r.name)}</h4>
                ${badge(r.status)}
              </div>
              <p class="meta">${esc(r.category)} &middot; ${esc(r.location)} &middot; ${esc(fmtDate(r.date))} &middot; <span class="ref">${esc(r.ref)}</span></p>
              <p class="desc">${esc(r.description)}</p>
              <p class="meta">${STATUS_TEXT[r.status] || ""}${r.status === "rejected" && r.rejectReason ? " &middot; Reason: " + esc(REJECT_REASONS[r.rejectReason].label) : ""}${r.adminNote ? " &middot; Officer note: " + esc(r.adminNote) : ""}</p>
              ${
                matches.length
                  ? `<div class="matches"><strong>Possible matches</strong>${matches
                      .map((m) => `<div class="match"><span>${esc(m.report.name)} <small>(${esc(m.report.ref)}, ${esc(m.report.location)})</small></span><span class="score">${m.total}%</span></div>`)
                      .join("")}<small class="muted">A match score does not prove ownership. You still need an officer-checked claim.</small></div>`
                  : ""
              }
            </div>
            ${r.status === "pending" ? `<button class="btn btn-ghost btn-sm" data-del="${r.id}">Delete</button>` : ""}
          </article>`;
        }).join("")
      : `<div class="empty"><h3>No reports yet</h3><p>Lost or found something? <a href="submit-report.html">Submit a report</a>.</p></div>`;

    const claimHtml = claims.length
      ? claims.map((c) => {
          const r = Store.reportById(c.reportId);
          return `
          <article class="row-card">
            <div class="row-main">
              <div class="row-title">
                <h4>${esc(r ? r.name : "Removed item")}</h4>
                ${badge(c.status)}
              </div>
              <p class="meta">Claim <span class="ref">${esc(c.ref)}</span> &middot; item ${esc(r ? r.ref : "-")} &middot; ${esc(fmtDate(c.createdAt))}</p>
              <p class="desc">${esc(c.explanation)}</p>
              ${c.proofFiles && c.proofFiles.length ? `<p class="meta">Private proof: ${c.proofFiles.map(esc).join(", ")}</p>` : ""}
              ${c.status === "approved" ? `<p class="note ok">Approved. Collection is by appointment. Sameu will confirm the location and time by email. Bring claim reference <strong>${esc(c.ref)}</strong> and your proof.</p>` : ""}
              ${c.status === "collected" ? `<p class="note ok">Handover confirmed. This report is resolved.</p>` : ""}
              ${c.status === "rejected" ? `<p class="note">The officer could not validate this claim. ${esc(c.adminNote || "")}</p>` : ""}
            </div>
          </article>`;
        }).join("")
      : `<div class="empty"><h3>No claims yet</h3><p>Found your item in <a href="found-items.html">Found Items</a>? Press “This is mine”.</p></div>`;

    root.innerHTML = `
      <div class="tabs" role="tablist">
        <button class="tab active" data-tab="reports">My reports (${reports.length})</button>
        <button class="tab" data-tab="claims">My claims (${claims.length})</button>
      </div>
      <div data-pane="reports">${reportHtml}</div>
      <div data-pane="claims" hidden>${claimHtml}</div>`;

    root.querySelectorAll("[data-tab]").forEach((t) =>
      t.addEventListener("click", () => {
        root.querySelectorAll("[data-tab]").forEach((x) => x.classList.toggle("active", x === t));
        root.querySelectorAll("[data-pane]").forEach((p) => (p.hidden = p.dataset.pane !== t.dataset.tab));
      })
    );
    root.querySelectorAll("[data-del]").forEach((b) =>
      b.addEventListener("click", async () => {
        if (!confirm("Delete this pending report?")) return;
        try {
          await Store.deleteReport(b.dataset.del);
          toast("Report deleted.");
          draw();
        } catch (ex) {
          toast(ex.message, "warn");
        }
      })
    );
  };
  draw();
}

document.addEventListener("DOMContentLoaded", () => {
  Store.ready.then(() => {
    initSubmitForm();
    initMyReports();
  });
});
