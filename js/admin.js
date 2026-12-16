/* ==========================================================
   admin.js  -  Officer dashboard
   Only an account with role = 'admin' in the database can
   open this page (see SETUP.md, step "make the admin").
   ========================================================== */

function initAdmin() {
  const root = document.getElementById("adminPanel");
  if (!root) return;
  const user = Store.currentUser();
  const denied = document.getElementById("adminDenied");

  if (!user) return; // sign-in card is shown by auth.js
  if (user.role !== "admin") {
    document.querySelectorAll("[data-gate]").forEach((g) => (g.hidden = true));
    denied.hidden = false;
    return;
  }

  let tab = "reports";

  const draw = () => {
    const reports = Store.getReports();
    const claims = Store.getClaims();
    const pendingReports = reports.filter((r) => r.status === "pending");
    const pendingClaims = claims.filter((c) => c.status === "pending");

    const stats = `
      <div class="stats">
        <div class="stat"><strong>${pendingReports.length}</strong><span>Reports to review</span></div>
        <div class="stat"><strong>${pendingClaims.length}</strong><span>Claims to review</span></div>
        <div class="stat"><strong>${reports.filter((r) => r.status === "approved").length}</strong><span>Public reports</span></div>
        <div class="stat"><strong>${reports.filter((r) => r.status === "resolved").length}</strong><span>Resolved</span></div>
      </div>`;

    let body = "";

    if (tab === "reports") {
      const order = { pending: 0, approved: 1, rejected: 2, resolved: 3 };
      const sorted = [...reports].sort((a, b) => order[a.status] - order[b.status]);
      body = sorted.length
        ? sorted.map((r) => {
            const owner = Store.userById(r.userId);
            return `
            <article class="row-card">
              ${r.photo ? `<img class="row-thumb" src="${r.photo}" alt="" />` : ""}
              <div class="row-main">
                <div class="row-title">
                  <span class="chip chip-${r.type}">${r.type === "lost" ? "Lost" : "Found"}</span>
                  <h4>${esc(r.name)}</h4>${badge(r.status)}
                </div>
                <p class="meta">${esc(r.category)} &middot; ${esc(r.location)} &middot; ${esc(fmtDate(r.date))} &middot; <span class="ref">${esc(r.ref)}</span></p>
                <p class="desc">${esc(r.description)}</p>
                <p class="meta">By ${esc(owner ? owner.email : "unknown")}${r.status === "rejected" && r.rejectReason ? " &middot; rejected: " + esc(REJECT_REASONS[r.rejectReason].label) : ""} &middot; private contact: ${esc(r.contact || "none")}</p>
              </div>
              <div class="row-actions">
                ${r.status === "pending" ? `
                  <button class="btn btn-primary btn-sm" data-report="${r.id}" data-do="approved">Approve</button>
                  <button class="btn btn-ghost btn-sm" data-report="${r.id}" data-do="rejected">Reject</button>` : ""}
                ${r.status === "approved" ? `<button class="btn btn-ghost btn-sm" data-report="${r.id}" data-do="resolved">Mark resolved</button>` : ""}
                <button class="btn btn-ghost btn-sm danger" data-report="${r.id}" data-do="delete">Delete</button>
              </div>
            </article>`;
          }).join("")
        : `<div class="empty"><h3>No reports yet</h3><p>Reports sent by users appear here for review. Use “Load demo data” to try the site.</p></div>`;
    }

    if (tab === "claims") {
      body = claims.length
        ? claims.map((c) => {
            const r = Store.reportById(c.reportId);
            const owner = Store.userById(c.userId);
            return `
            <article class="row-card">
              <div class="row-main">
                <div class="row-title"><h4>${esc(r ? r.name : "Removed item")}</h4>${badge(c.status)}</div>
                <p class="meta">Claim <span class="ref">${esc(c.ref)}</span> &middot; item ${esc(r ? r.ref : "-")} &middot; claimant ${esc(owner ? owner.email : "?")}</p>
                <p class="desc"><strong>Ownership explanation:</strong> ${esc(c.explanation)}</p>
                ${c.proofFiles && c.proofFiles.length ? `<p class="meta">Proof files: ${c.proofFiles.map(esc).join(", ")}</p>` : ""}
              </div>
              <div class="row-actions">
                ${c.status === "pending" ? `
                  <button class="btn btn-primary btn-sm" data-claim="${c.id}" data-do="approved">Validate</button>
                  <button class="btn btn-ghost btn-sm" data-claim="${c.id}" data-do="rejected">Decline</button>` : ""}
                ${c.status === "approved" ? `<button class="btn btn-primary btn-sm" data-claim="${c.id}" data-do="collected">Confirm handover</button>` : ""}
              </div>
            </article>`;
          }).join("")
        : `<div class="empty"><h3>No claims yet</h3><p>Private claims from users appear here.</p></div>`;
    }

    if (tab === "matches") {
      const lost = reports.filter((r) => r.status === "approved" && r.type === "lost");
      const rows = [];
      lost.forEach((l) => Store.matchesFor(l, 2).forEach((m) => rows.push({ lost: l, ...m })));
      rows.sort((a, b) => b.total - a.total);
      body = rows.length
        ? `<div class="table-wrap"><table class="table">
            <thead><tr><th>Lost report</th><th>Possible found report</th><th>Score</th><th>Name 35</th><th>Category 20</th><th>Description 20</th><th>Location 15</th><th>Date 10</th></tr></thead>
            <tbody>${rows.map((m) => `
              <tr>
                <td>${esc(m.lost.name)}<br><small>${esc(m.lost.ref)}</small></td>
                <td>${esc(m.report.name)}<br><small>${esc(m.report.ref)}</small></td>
                <td><span class="score">${m.total}%</span></td>
                <td>${m.parts.name.toFixed(0)}</td><td>${m.parts.category.toFixed(0)}</td>
                <td>${m.parts.description.toFixed(0)}</td><td>${m.parts.location.toFixed(0)}</td><td>${m.parts.date.toFixed(0)}</td>
              </tr>`).join("")}</tbody></table></div>
            <p class="muted">Scores use: Name 35%, Category 20%, Description 20%, Location 15%, Date 10%. A high score does not prove ownership.</p>`
        : `<div class="empty"><h3>No suggested matches</h3><p>Approve some lost and found reports first.</p></div>`;
    }

    root.innerHTML = `
      ${stats}
      <div class="admin-bar">
        <div class="tabs">
          <button class="tab ${tab === "reports" ? "active" : ""}" data-tab="reports">Reports</button>
          <button class="tab ${tab === "claims" ? "active" : ""}" data-tab="claims">Claims</button>
          <button class="tab ${tab === "matches" ? "active" : ""}" data-tab="matches">Matches</button>
        </div>
        <div class="btn-row">
          <button class="btn btn-ghost btn-sm" data-refresh>Refresh</button>
          <button class="btn btn-ghost btn-sm" data-demo>Load demo data</button>
          <button class="btn btn-ghost btn-sm danger" data-reset>Clear all reports</button>
        </div>
      </div>
      <div class="admin-body">${body}</div>`;
  };

  const run = async (fn, okMsg) => {
    try {
      await fn();
      if (okMsg) toast(okMsg);
    } catch (ex) {
      toast(ex.message, "warn");
    }
    draw();
  };

  function openRejectModal(id) {
    const report = Store.reportById(id);
    if (!report) return;
    const modal = openModal(`
      <h3>Reject: ${esc(report.name)}</h3>
      <p class="muted">The user will get an email saying why the report was not accepted.</p>
      <form class="form" novalidate>
        <label>Reason
          <select name="reason" required>
            <option value="">Choose a reason</option>
            ${Object.entries(REJECT_REASONS).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join("")}
          </select>
        </label>
        <label>Extra note for the user (optional)
          <textarea name="note" rows="3" placeholder="e.g. Please add the exact location and a clear description."></textarea>
        </label>
        <p class="form-error" role="alert"></p>
        <div class="btn-row">
          <button class="btn btn-primary" type="submit">Reject and send email</button>
          <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
        </div>
      </form>`);
    modal.querySelector("[data-cancel]").onclick = closeModal;
    const form = modal.querySelector("form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const reason = form.elements.reason.value;
      const note = form.elements.note.value.trim();
      if (!reason) return (form.querySelector(".form-error").textContent = "Please choose a reason.");
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        await Store.updateReport(id, { status: "rejected", rejectReason: reason, adminNote: note });
      } catch (ex) {
        btn.disabled = false;
        return (form.querySelector(".form-error").textContent = ex.message);
      }
      const mail = await Store.sendRejectionEmail(report, reason, note);
      closeModal();
      if (mail.ok) toast("Report rejected. Email sent to the user.");
      else toast("Report rejected, but the email was NOT sent: " + mail.error, "warn");
      draw();
    });
  }

  root.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;

    if (t.dataset.tab) { tab = t.dataset.tab; return draw(); }

    if (t.hasAttribute("data-refresh")) {
      return run(() => Store.reload(), "Refreshed.");
    }
    if (t.hasAttribute("data-demo")) {
      return run(() => Store.loadDemo(), "Demo data added. Check Lost Items and Found Items.");
    }
    if (t.hasAttribute("data-reset")) {
      if (!confirm("Delete ALL reports and claims from the database?")) return;
      return run(() => Store.resetAll(), "All reports and claims cleared.");
    }

    if (t.dataset.report) {
      const id = t.dataset.report;
      const act = t.dataset.do;
      if (act === "delete") {
        if (!confirm("Delete this report?")) return;
        return run(() => Store.deleteReport(id), "Report deleted.");
      }
      if (act === "rejected") return openRejectModal(id);
      return run(() => Store.updateReport(id, { status: act }), "Report updated.");
    }

    if (t.dataset.claim) {
      const id = t.dataset.claim;
      const act = t.dataset.do;
      const patch = { status: act };
      if (act === "rejected") patch.adminNote = prompt("Reason for declining (optional):") || "";
      return run(async () => {
        const claim = await Store.updateClaim(id, patch);
        if (act === "collected") await Store.updateReport(claim.reportId, { status: "resolved" });
      }, "Claim updated.");
    }
  });

  draw();
}

document.addEventListener("DOMContentLoaded", () => Store.ready.then(initAdmin));
