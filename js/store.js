/* ==========================================================
   store.js  -  Data layer (Supabase database + EmailJS)
   Users, session, reports, claims + match scoring.

   How it works: when a page opens, everything the signed-in
   person is allowed to see is loaded once into memory
   (Store.ready). Reading is then instant. Every write goes
   to Supabase first and then reloads the data.
   The database itself decides who may see or change what
   (see supabase/schema.sql), not this file.
   ========================================================== */

const CATEGORIES = [
  "Electronics",
  "Bags & Wallets",
  "Keys",
  "Documents",
  "Clothing",
  "Jewellery",
  "Other",
];

// Match scoring weights (same as the original website)
const WEIGHTS = { name: 35, category: 20, description: 20, location: 15, date: 10 };

// Reasons the admin can choose when rejecting a report
const REJECT_REASONS = {
  less_info: {
    label: "Less information",
    text: "your report does not contain enough information for us to verify it.",
  },
  fake_info: {
    label: "Fake information",
    text: "the information in your report appears to be fake or could not be trusted.",
  },
};

const Store = (() => {
  const isSet = (v) => v && !String(v).startsWith("YOUR_");
  const cfg = typeof CONFIG !== "undefined" ? CONFIG : {};
  const configured = isSet(cfg.SUPABASE_URL) && isSet(cfg.SUPABASE_ANON_KEY);
  const emailConfigured =
    isSet(cfg.EMAILJS_PUBLIC_KEY) && isSet(cfg.EMAILJS_SERVICE_ID) && isSet(cfg.EMAILJS_TEMPLATE_ID);

  const db =
    configured && typeof supabase !== "undefined"
      ? supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
      : null;

  const state = { user: null, reports: [], claims: [], profiles: {} };

  const refCode = (prefix) =>
    prefix + "-" + Math.random().toString(36).slice(2, 8).toUpperCase();

  // Throw a readable error if Supabase answered with one
  function must(res) {
    if (res.error) {
      console.error(res.error);
      throw new Error(res.error.message || "Database error.");
    }
    return res.data;
  }

  /* ---------- Row <-> object converters ---------- */
  const toReport = (r, contact) => ({
    id: r.id,
    ref: r.ref,
    type: r.type,
    name: r.name,
    category: r.category,
    description: r.description || "",
    location: r.location || "",
    date: r.date || "",
    photo: r.photo || "",
    userId: r.user_id,
    status: r.status,
    adminNote: r.admin_note || "",
    rejectReason: r.reject_reason || "",
    createdAt: r.created_at,
    contact: contact || "",
  });

  const toClaim = (c) => ({
    id: c.id,
    ref: c.ref,
    reportId: c.report_id,
    userId: c.user_id,
    explanation: c.explanation,
    proofFiles: c.proof_files || [],
    status: c.status,
    adminNote: c.admin_note || "",
    createdAt: c.created_at,
  });

  /* ---------- Loading ---------- */
  async function loadSession() {
    state.user = null;
    state.profiles = {};
    if (!db) return;
    const { data } = await db.auth.getSession();
    const session = data && data.session;
    if (!session) return;
    const prof = must(await db.from("profiles").select("*"));
    prof.forEach((p) => {
      state.profiles[p.id] = { id: p.id, name: p.name, email: p.email, role: p.role };
    });
    state.user = state.profiles[session.user.id] || null;
  }

  async function loadData() {
    if (!db) return;
    const reports = must(await db.from("reports").select("*").order("created_at", { ascending: false }));
    let contacts = {};
    if (state.user) {
      const priv = must(await db.from("report_private").select("*"));
      priv.forEach((p) => (contacts[p.report_id] = p.contact));
      const claims = must(await db.from("claims").select("*").order("created_at", { ascending: false }));
      state.claims = claims.map(toClaim);
    } else {
      state.claims = [];
    }
    state.reports = reports.map((r) => toReport(r, contacts[r.id]));
  }

  const ready = (async () => {
    if (!db) {
      console.warn("Lost & Found: Supabase keys are not set. Fill in js/config.js (see SETUP.md).");
      return;
    }
    try {
      await loadSession();
      await loadData();
    } catch (e) {
      console.error(e);
      if (typeof toast === "function") toast("Could not load data: " + e.message, "warn");
    }
  })();

  const reload = async () => {
    await loadSession();
    await loadData();
  };

  function needDb() {
    if (!db) throw new Error("The database is not connected yet. Fill in js/config.js (see SETUP.md).");
  }

  /* ---------- Users & session ---------- */
  async function register(name, email, password) {
    try {
      needDb();
      email = email.trim().toLowerCase();
      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: { data: { name: name.trim() } },
      });
      if (error) {
        if (/already/i.test(error.message)) {
          return { ok: false, error: "An account with this email already exists." };
        }
        return { ok: false, error: error.message };
      }
      if (!data.session) {
        // Happens when "Confirm email" is still ON in Supabase
        const again = await db.auth.signInWithPassword({ email, password });
        if (again.error) {
          return {
            ok: false,
            error: "Account created, but Supabase is asking for email confirmation. Turn off “Confirm email” in Supabase (see SETUP.md).",
          };
        }
      }
      await reload();
      return { ok: true, user: state.user };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  async function login(email, password) {
    try {
      needDb();
      const { error } = await db.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) return { ok: false, error: "Wrong email or password." };
      await reload();
      return { ok: true, user: state.user };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  async function logout() {
    if (db) await db.auth.signOut();
    state.user = null;
  }

  const currentUser = () => state.user;
  const userById = (id) => state.profiles[id] || null;

  /* ---------- Photos ---------- */
  async function uploadPhoto(blob) {
    if (!blob) return "";
    const path = `${state.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const up = await db.storage.from("report-photos").upload(path, blob, { contentType: "image/jpeg" });
    if (up.error) throw new Error("Photo upload failed: " + up.error.message);
    return db.storage.from("report-photos").getPublicUrl(path).data.publicUrl;
  }

  /* ---------- Reports ---------- */
  const getReports = () => state.reports;
  const reportById = (id) => state.reports.find((r) => r.id === id) || null;

  // data: { type, name, category, description, date, location, contact, photoBlob }
  async function addReport(data) {
    needDb();
    if (!state.user) throw new Error("Please sign in first.");
    const photo = await uploadPhoto(data.photoBlob);
    const row = must(
      await db
        .from("reports")
        .insert({
          ref: refCode("LF"),
          user_id: state.user.id,
          type: data.type,
          name: data.name,
          category: data.category,
          description: data.description,
          location: data.location,
          date: data.date || null,
          photo,
          status: "pending",
        })
        .select()
        .single()
    );
    must(await db.from("report_private").insert({ report_id: row.id, contact: data.contact || "" }));
    await loadData();
    return toReport(row, data.contact);
  }

  // patch keys: status, adminNote, rejectReason  (admin only)
  async function updateReport(id, patch) {
    needDb();
    const row = {};
    if ("status" in patch) row.status = patch.status;
    if ("adminNote" in patch) row.admin_note = patch.adminNote;
    if ("rejectReason" in patch) row.reject_reason = patch.rejectReason || null;
    must(await db.from("reports").update(row).eq("id", id));
    await loadData();
    return reportById(id);
  }

  async function deleteReport(id) {
    needDb();
    must(await db.from("reports").delete().eq("id", id));
    await loadData();
  }

  /* ---------- Claims ---------- */
  const getClaims = () => state.claims;

  async function addClaim(data) {
    needDb();
    if (!state.user) throw new Error("Please sign in first.");
    const row = must(
      await db
        .from("claims")
        .insert({
          ref: refCode("CL"),
          report_id: data.reportId,
          user_id: state.user.id,
          explanation: data.explanation,
          proof_files: data.proofFiles || [],
          status: "pending",
        })
        .select()
        .single()
    );
    await loadData();
    return toClaim(row);
  }

  async function updateClaim(id, patch) {
    needDb();
    const row = {};
    if ("status" in patch) row.status = patch.status;
    if ("adminNote" in patch) row.admin_note = patch.adminNote;
    const saved = must(await db.from("claims").update(row).eq("id", id).select().single());
    await loadData();
    return toClaim(saved);
  }

  /* ---------- Rejection email (EmailJS) ---------- */
  async function sendRejectionEmail(report, reasonKey, note) {
    if (!emailConfigured || typeof emailjs === "undefined") {
      return { ok: false, error: "EmailJS keys are not set in js/config.js." };
    }
    const owner = userById(report.userId);
    if (!owner || !owner.email) return { ok: false, error: "Could not find the user's email." };
    const reason = REJECT_REASONS[reasonKey];
    try {
      await emailjs.send(
        cfg.EMAILJS_SERVICE_ID,
        cfg.EMAILJS_TEMPLATE_ID,
        {
          to_email: owner.email,
          to_name: owner.name || "there",
          item_name: report.name,
          report_ref: report.ref,
          reason_title: reason.label,
          reason_text: reason.text,
          admin_note: note || "No extra note.",
        },
        { publicKey: cfg.EMAILJS_PUBLIC_KEY }
      );
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e && (e.text || e.message)) || "Email failed." };
    }
  }

  /* ---------- Match scoring ---------- */
  const tokens = (s) =>
    new Set(
      (s || "")
        .toLowerCase()
        .replace(/[^a-z0-9ঀ-৿\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 1)
    );

  function similarity(a, b) {
    const A = tokens(a);
    const B = tokens(b);
    if (!A.size || !B.size) return 0;
    let common = 0;
    A.forEach((w) => B.has(w) && common++);
    return common / (A.size + B.size - common); // Jaccard
  }

  function dateScore(d1, d2) {
    if (!d1 || !d2) return 0;
    const days = Math.abs(new Date(d1) - new Date(d2)) / 86400000;
    return Math.max(0, 1 - days / 14); // full score same day, 0 after 14 days
  }

  function matchScore(a, b) {
    const parts = {
      name: similarity(a.name, b.name) * WEIGHTS.name,
      category: (a.category === b.category ? 1 : 0) * WEIGHTS.category,
      description: similarity(a.description, b.description) * WEIGHTS.description,
      location: similarity(a.location, b.location) * WEIGHTS.location,
      date: dateScore(a.date, b.date) * WEIGHTS.date,
    };
    const total = Math.round(Object.values(parts).reduce((x, y) => x + y, 0));
    return { total, parts };
  }

  // Best matches for one report (approved reports of the opposite type)
  function matchesFor(report, limit = 3) {
    const opposite = report.type === "lost" ? "found" : "lost";
    return getReports()
      .filter((r) => r.status === "approved" && r.type === opposite)
      .map((r) => ({ report: r, ...matchScore(report, r) }))
      .filter((m) => m.total >= 20)
      .sort((a, b) => b.total - a.total)
      .slice(0, limit);
  }

  /* ---------- Demo data (admin only) ---------- */
  async function loadDemo() {
    needDb();
    const today = new Date();
    const d = (n) => {
      const x = new Date(today);
      x.setDate(x.getDate() - n);
      return x.toISOString().slice(0, 10);
    };
    const demo = [
      ["lost", "Black Samsung Galaxy phone", "Electronics", "Black Samsung phone with a cracked corner and blue cover.", "Savar Bus Stand", 2],
      ["found", "Samsung phone with blue cover", "Electronics", "Found a black Samsung phone with a blue cover near the bus stand.", "Savar Bus Stand", 1],
      ["lost", "Brown leather wallet", "Bags & Wallets", "Brown leather wallet with student ID card and some cash.", "Jahangirnagar University Library", 4],
      ["found", "Car key with red keychain", "Keys", "Toyota car key with a red keychain found near the cafeteria.", "University Cafeteria", 3],
      ["lost", "Silver wrist watch", "Jewellery", "Silver analog wrist watch with a metal strap.", "Dhaka Mohammadpur", 6],
      ["found", "Blue backpack", "Bags & Wallets", "Blue backpack with notebooks and a water bottle inside.", "Academic Building 2", 5],
      ["found", "National ID card", "Documents", "An ID card was found on the floor. Owner must describe the details.", "Central Mosque Gate", 7],
      ["lost", "Grey hoodie", "Clothing", "Grey hoodie with a small logo on the chest.", "Sports Field", 8],
    ];
    must(
      await db.from("reports").insert(
        demo.map(([type, name, category, description, location, ago]) => ({
          ref: refCode("LF"),
          user_id: state.user.id,
          type, name, category, description, location,
          date: d(ago),
          photo: "",
          status: "approved",
        }))
      )
    );
    await loadData();
  }

  async function resetAll() {
    needDb();
    must(await db.from("reports").delete().neq("status", "__none__")); // claims go with them
    await loadData();
  }

  return {
    ready, reload, configured, emailConfigured,
    register, login, logout, currentUser, userById,
    getReports, addReport, updateReport, deleteReport, reportById,
    getClaims, addClaim, updateClaim, sendRejectionEmail,
    matchScore, matchesFor, loadDemo, resetAll,
  };
})();

/* ---------- Small shared helpers ---------- */
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const badge = (status) =>
  `<span class="badge badge-${status}">${esc(status.charAt(0).toUpperCase() + status.slice(1))}</span>`;

const fmtDate = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

// Resize an uploaded photo (max 1000px, JPEG) and return it as a Blob ready to upload
function readPhoto(file, maxSize = 1000) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null);
    if (!file.type.startsWith("image/")) return reject(new Error("Please choose an image file."));
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("Could not process that image."))),
          "image/jpeg",
          0.8
        );
      };
      img.onerror = () => reject(new Error("Could not read that image."));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}
