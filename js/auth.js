/* ==========================================================
   auth.js  -  Sign in / create account card
   Put <div data-auth></div> anywhere. When the user is
   signed in the card turns into a small "welcome" box.
   Pages that need a login use  <div data-gate> ... </div>
   (content inside is hidden until signed in).
   ========================================================== */

function renderAuthCards() {
  document.querySelectorAll("[data-auth]").forEach((box) => {
    const user = Store.currentUser();
    if (user) {
      box.innerHTML = `
        <div class="card auth-card">
          <h3>Welcome, ${esc(user.name)}</h3>
          <p class="muted">You are signed in as <strong>${esc(user.email)}</strong>${user.role === "admin" ? " (officer)" : ""}.</p>
          <div class="btn-row">
            <a class="btn btn-primary" href="submit-report.html">Submit a report</a>
            <a class="btn btn-ghost" href="my-reports.html">My reports &amp; claims</a>
            ${user.role === "admin" ? '<a class="btn btn-ghost" href="admin.html">Admin dashboard</a>' : ""}
            <button class="btn btn-ghost" data-logout>Sign out</button>
          </div>
        </div>`;
      box.querySelector("[data-logout]").addEventListener("click", async () => {
        await Store.logout();
        location.reload();
      });
      return;
    }

    let mode = "login";
    const draw = () => {
      box.innerHTML = `
        <div class="card auth-card">
          <h3>${mode === "login" ? "Sign in to Lost and Found" : "Create your account"}</h3>
          <p class="muted">Use an account to submit reports, track matches and make private claims.</p>
          <form class="form" novalidate>
            ${mode === "register" ? `<label>Full name<input type="text" name="name" autocomplete="name" required /></label>` : ""}
            <label>Email<input type="email" name="email" autocomplete="email" required /></label>
            <label>Password<input type="password" name="password" autocomplete="${mode === "login" ? "current-password" : "new-password"}" minlength="6" required /></label>
            <p class="form-error" role="alert"></p>
            <div class="btn-row">
              <button class="btn btn-primary" type="submit">${mode === "login" ? "Sign in" : "Create account"}</button>
              <button class="btn btn-ghost" type="button" data-switch>${mode === "login" ? "Create an account" : "I already have an account"}</button>
            </div>
          </form>
        </div>`;
      const form = box.querySelector("form");
      const err = box.querySelector(".form-error");
      box.querySelector("[data-switch]").addEventListener("click", () => {
        mode = mode === "login" ? "register" : "login";
        draw();
      });
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const f = new FormData(form);
        const email = (f.get("email") || "").trim();
        const password = f.get("password") || "";
        if (!/^\S+@\S+\.\S+$/.test(email)) return (err.textContent = "Please enter a valid email.");
        if (password.length < 6) return (err.textContent = "Password must be at least 6 characters.");
        const btn = form.querySelector("button[type=submit]");
        let name = "";
        if (mode === "register") {
          name = (f.get("name") || "").trim();
          if (!name) return (err.textContent = "Please enter your name.");
        }
        err.textContent = "";
        btn.disabled = true;
        const res = mode === "login" ? await Store.login(email, password) : await Store.register(name, email, password);
        btn.disabled = false;
        if (!res.ok) return (err.textContent = res.error);
        location.reload();
      });
    };
    draw();
  });

  // Show/hide gated content
  const user = Store.currentUser();
  document.querySelectorAll("[data-gate]").forEach((el) => {
    el.hidden = !user;
  });
  document.querySelectorAll("[data-signed-out]").forEach((el) => {
    el.hidden = !!user;
  });
}

document.addEventListener("DOMContentLoaded", () => {
  Store.ready.then(() => {
    renderAuthCards();
    if (!Store.configured) {
      const bar = document.createElement("div");
      bar.className = "note";
      bar.style.cssText = "margin:0;padding:10px 16px;text-align:center;background:#fff4d6;color:#6b4e00";
      bar.textContent = "Database not connected yet. Fill in js/config.js (see SETUP.md).";
      document.body.prepend(bar);
    }
  });
});
