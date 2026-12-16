/* ==========================================================
   browse.js  -  Search + filter + pagination of approved reports
   Usage:  <div data-browse data-type="lost|found|all" data-tabs></div>
   ========================================================== */

const PAGE_SIZE = 6;

function initBrowse(root) {
  const fixed = root.dataset.type || "all"; // lost | found | all
  const showTabs = root.hasAttribute("data-tabs");
  const state = { type: fixed, q: "", category: "", location: "", date: "", page: 1 };

  const typeLabel = { lost: "Lost", found: "Found" };

  root.innerHTML = `
    <div class="browse-top">
      ${
        showTabs
          ? `<div class="tabs" role="tablist">
              <button class="tab active" data-type="all" role="tab">All</button>
              <button class="tab" data-type="lost" role="tab">Lost</button>
              <button class="tab" data-type="found" role="tab">Found</button>
            </div>`
          : `<span class="chip chip-${fixed}">${typeLabel[fixed] || "All"}</span>`
      }
      <a class="btn btn-primary btn-sm" href="submit-report.html${fixed === "found" ? "#found" : ""}">Submit a report</a>
    </div>

    <form class="filters" autocomplete="off">
      <label>Item name or Transcript ID
        <input type="search" name="q" placeholder="e.g. black wallet or LF-AB12CD" />
      </label>
      <label>Category
        <select name="category">
          <option value="">All categories</option>
          ${CATEGORIES.map((c) => `<option>${esc(c)}</option>`).join("")}
        </select>
      </label>
      <label>Location
        <input type="text" name="location" placeholder="Where?" />
      </label>
      <label>Date lost or found
        <input type="date" name="date" />
      </label>
      <button type="button" class="btn btn-ghost" data-clear>Clear filters</button>
    </form>

    <div class="results" aria-live="polite"></div>
    <div class="pager"></div>`;

  const form = root.querySelector("form");
  const results = root.querySelector(".results");
  const pager = root.querySelector(".pager");

  function filtered() {
    const q = state.q.trim().toLowerCase();
    const loc = state.location.trim().toLowerCase();
    return Store.getReports()
      .filter((r) => r.status === "approved")
      .filter((r) => state.type === "all" || r.type === state.type)
      .filter((r) => !q || r.name.toLowerCase().includes(q) || r.ref.toLowerCase().includes(q) || (r.description || "").toLowerCase().includes(q))
      .filter((r) => !state.category || r.category === state.category)
      .filter((r) => !loc || (r.location || "").toLowerCase().includes(loc))
      .filter((r) => !state.date || r.date === state.date)
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }

  function card(r) {
    const photo = r.photo
      ? `<img src="${r.photo}" alt="${esc(r.name)}" loading="lazy" />`
      : `<div class="no-photo"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/></svg></div>`;
    const action =
      r.type === "found"
        ? `<button class="btn btn-primary btn-sm" data-claim="${r.id}">This is mine</button>`
        : `<a class="btn btn-ghost btn-sm" href="submit-report.html#found">I found this</a>`;
    return `
      <article class="item-card">
        <div class="item-photo">${photo}<span class="chip chip-${r.type}">${typeLabel[r.type]}</span></div>
        <div class="item-body">
          <h4>${esc(r.name)}</h4>
          <p class="meta">${esc(r.category)} &middot; ${esc(r.location || "Location not given")}</p>
          <p class="meta">${esc(fmtDate(r.date))} &middot; <span class="ref">${esc(r.ref)}</span></p>
          <p class="desc">${esc((r.description || "").slice(0, 110))}${(r.description || "").length > 110 ? "…" : ""}</p>
          <div class="item-actions">${action}</div>
        </div>
      </article>`;
  }

  function draw() {
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    state.page = Math.min(state.page, pages);
    const slice = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);

    results.innerHTML = slice.length
      ? `<div class="item-grid">${slice.map(card).join("")}</div>`
      : `<div class="empty">
           <h3>No matching reports yet</h3>
           <p>Try another filter. Reports appear here only after officer approval.</p>
         </div>`;

    pager.innerHTML = `
      <button class="btn btn-ghost btn-sm" data-prev ${state.page <= 1 ? "disabled" : ""}>Previous</button>
      <span>Page ${state.page}${pages > 1 ? " of " + pages : ""}</span>
      <button class="btn btn-ghost btn-sm" data-next ${state.page >= pages ? "disabled" : ""}>Next</button>`;
    pager.querySelector("[data-prev]").onclick = () => { state.page--; draw(); };
    pager.querySelector("[data-next]").onclick = () => { state.page++; draw(); };
  }

  form.addEventListener("input", () => {
    const f = new FormData(form);
    state.q = f.get("q") || "";
    state.category = f.get("category") || "";
    state.location = f.get("location") || "";
    state.date = f.get("date") || "";
    state.page = 1;
    draw();
  });
  form.addEventListener("submit", (e) => e.preventDefault());
  root.querySelector("[data-clear]").addEventListener("click", () => {
    form.reset();
    Object.assign(state, { q: "", category: "", location: "", date: "", page: 1 });
    draw();
  });

  root.querySelectorAll(".tab").forEach((tab) =>
    tab.addEventListener("click", () => {
      root.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      state.type = tab.dataset.type;
      state.page = 1;
      draw();
    })
  );

  results.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-claim]");
    if (btn) openClaimModal(Store.reportById(btn.dataset.claim));
  });

  draw();
}

/* ---------- Private ownership claim ---------- */
function openClaimModal(report) {
  if (!report) return;
  const user = Store.currentUser();
  if (!user) {
    toast("Please sign in first to make a private claim.", "warn");
    setTimeout(() => (location.href = "my-reports.html"), 900);
    return;
  }
  if (report.userId === user.id) {
    return toast("You cannot claim your own found report.", "warn");
  }
  const already = Store.getClaims().some((c) => c.reportId === report.id && c.userId === user.id);
  if (already) return toast("You already sent a claim for this item. See My Reports & Claims.", "warn");

  const modal = openModal(`
    <h3>Claim: ${esc(report.name)}</h3>
    <p class="muted">Reference <strong>${esc(report.ref)}</strong>. Your proof stays private. Only you and the officers can see it.</p>
    <form class="form" novalidate>
      <label>Explain why this item is yours
        <textarea name="explanation" rows="4" placeholder="Describe unique marks, contents, when and where you lost it…" required></textarea>
      </label>
      <label>Proof (receipt, serial number photo, etc.)
        <input type="file" name="proof" accept="image/*,.pdf" multiple />
      </label>
      <p class="note">Keep unique identifying details private. Do not put passwords or payment details here.</p>
      <p class="form-error" role="alert"></p>
      <div class="btn-row">
        <button class="btn btn-primary" type="submit">Send claim</button>
        <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
      </div>
    </form>`);

  modal.querySelector("[data-cancel]").onclick = closeModal;
  const form = modal.querySelector("form");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const explanation = (f.get("explanation") || "").trim();
    if (explanation.length < 15) {
      return (form.querySelector(".form-error").textContent = "Please explain in a bit more detail (at least 15 characters).");
    }
    const files = [...form.elements.proof.files].map((x) => x.name);
    const sendBtn = form.querySelector("button[type=submit]");
    sendBtn.disabled = true;
    try {
      const claim = await Store.addClaim({ reportId: report.id, explanation, proofFiles: files });
      closeModal();
      toast("Claim " + claim.ref + " sent. An officer will review it.");
    } catch (ex) {
      sendBtn.disabled = false;
      form.querySelector(".form-error").textContent = ex.message;
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  Store.ready.then(() => document.querySelectorAll("[data-browse]").forEach(initBrowse));
});
