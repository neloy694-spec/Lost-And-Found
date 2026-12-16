/* ==========================================================
   layout.js  -  Shared header, footer, toast, modal
   Every page has <body data-page="..."> and empty
   #site-header / #site-footer placeholders filled here.
   ========================================================== */

const IMG = {
  hero: "https://framerusercontent.com/images/BDRNIAqfZKy18AUtRfqaZ7ZJ0NY.jpg?width=1600&height=1067",
  about: "https://framerusercontent.com/images/sLUgA3ZvHOwnTcbXemXPdkKaWU.jpg?width=1400&height=870",
  step1: "https://framerusercontent.com/images/p0gPrHeyibnxTEFUsM336Fm32bQ.jpg?width=900&height=600",
  step2: "https://framerusercontent.com/images/DflKlPuaitW48zBFu5T542aws.jpg?width=900&height=600",
  step3: "https://framerusercontent.com/images/nkCOMdvvYprxHpC2leVl4RKTYL4.jpg?width=900&height=600",
  step4: "https://framerusercontent.com/images/cwzAOVbnkXUwxPmZGIXf2Ocdtg.jpg?width=700&height=526",
};

const CONTACT_EMAIL = "shahariyasameu22704@gmail.com";

(function renderLayout() {
  const page = document.body.dataset.page || "";
  const home = page === "home";
  const link = (file, hash = "") => (home && hash ? hash : file + hash);

  const nav = (file, label, key) =>
    `<a href="${file}" class="${page === key ? "active" : ""}">${label}</a>`;

  const header = document.getElementById("site-header");
  if (header) {
    header.innerHTML = `
      <div class="container nav-wrap">
        <a href="index.html" class="brand">
          <span class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
          </span>
          <span class="brand-text">
            <strong>Lost &amp; Found</strong>
            <small>Helping items find their way home.</small>
          </span>
        </a>
        <button class="nav-toggle" aria-label="Open menu" aria-expanded="false" id="navToggle">
          <span></span><span></span><span></span>
        </button>
        <nav class="nav" id="mainNav" aria-label="Main">
          ${nav("index.html", "Home", "home")}
          ${nav("lost-items.html", "Lost Items", "lost")}
          ${nav("found-items.html", "Found Items", "found")}
          <a href="contact.html" class="btn btn-primary btn-sm">Contact Us</a>
        </nav>
      </div>`;
    const toggle = document.getElementById("navToggle");
    const mainNav = document.getElementById("mainNav");
    toggle.addEventListener("click", () => {
      const open = mainNav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open);
    });
    window.addEventListener("scroll", () => {
      header.classList.toggle("scrolled", window.scrollY > 8);
    });
  }

  const footer = document.getElementById("site-footer");
  if (footer) {
    footer.innerHTML = `
      <section class="cta-band">
        <img src="${IMG.hero}" alt="" loading="lazy" />
        <div class="cta-overlay"></div>
        <div class="container cta-inner">
          <h2>Help something lost find its way home.</h2>
          <p>Found an item? Lost something important? Start with a report or browse the latest approved items.</p>
          <a class="btn btn-light" href="${link("index.html", "#items")}">Browse Items</a>
        </div>
      </section>
      <div class="footer-main">
        <div class="container footer-grid">
          <div>
            <a href="index.html" class="brand brand-footer">
              <span class="brand-mark" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
              </span>
              <span class="brand-text"><strong>Lost &amp; Found</strong></span>
            </a>
            <p class="muted">Helping items find their way home.</p>
          </div>
          <div>
            <h4>Navigation</h4>
            <ul>
              <li><a href="${link("index.html", "#about")}">About Lost and Found</a></li>
              <li><a href="lost-items.html">Lost Items</a></li>
              <li><a href="found-items.html">Found Items</a></li>
              <li><a href="${link("index.html", "#steps")}">How it works</a></li>
              <li><a href="${link("index.html", "#contact")}">Need help?</a></li>
              <li><a href="submit-report.html">Submit a Report</a></li>
              <li><a href="${link("index.html", "#safe-collection")}">Safe Collection</a></li>
              <li><a href="${link("index.html", "#faq")}">Questions &amp; answers</a></li>
            </ul>
          </div>
          <div>
            <h4>Account</h4>
            <ul>
              <li><a href="my-reports.html">My Reports &amp; Claims</a></li>
              <li><a href="admin.html">Admin Access</a></li>
              <li><a href="contact.html">Contact Us</a></li>
              <li><a href="privacy.html">Privacy Policy</a></li>
              <li><a href="terms.html">Terms of Use</a></li>
            </ul>
          </div>
        </div>
        <div class="container footer-bottom">
          <span>&copy; 2026 Lost and Found. All rights reserved.</span>
          <span>A little kindness. A way back home.</span>
        </div>
      </div>`;
  }

  // Smooth reveal on scroll
  const reveal = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.12 }
    );
    reveal.forEach((el) => io.observe(el));
  } else {
    reveal.forEach((el) => el.classList.add("in"));
  }
})();

/* ---------- Toast ---------- */
function toast(message, type = "ok") {
  let box = document.getElementById("toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    document.body.appendChild(box);
  }
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = message;
  box.appendChild(t);
  setTimeout(() => t.classList.add("show"), 10);
  setTimeout(() => {
    t.classList.remove("show");
    setTimeout(() => t.remove(), 300);
  }, 3200);
}

/* ---------- Modal ---------- */
function openModal(html) {
  closeModal();
  const wrap = document.createElement("div");
  wrap.className = "modal-backdrop";
  wrap.id = "modal";
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
      <button class="modal-close" aria-label="Close">&times;</button>${html}</div>`;
  wrap.addEventListener("click", (e) => {
    if (e.target === wrap || e.target.classList.contains("modal-close")) closeModal();
  });
  document.body.appendChild(wrap);
  document.body.classList.add("no-scroll");
  return wrap.querySelector(".modal");
}

function closeModal() {
  const m = document.getElementById("modal");
  if (m) m.remove();
  document.body.classList.remove("no-scroll");
}

document.addEventListener("keydown", (e) => e.key === "Escape" && closeModal());
