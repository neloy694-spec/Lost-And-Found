# Lost & Found (HTML, CSS, JavaScript)

DWP course project. Plain HTML, CSS and JavaScript only. No framework, no build step, no server.

## Run

First do the one-time setup in **SETUP.md** (Supabase database + EmailJS keys in `js/config.js`),
then open the folder in VS Code and use Live Server.

## Quick demo flow for the teacher

1. Create a normal user account and **Submit a report**. It is *pending* and not public.
2. Sign in as the admin -> **Admin**: **Approve** (goes public) or **Reject** (choose "Less information" or "Fake information"; the user gets an email).
3. As the user press **This is mine** on a found item to send a private claim.
4. Admin: **Claims -> Validate -> Confirm handover**. The report becomes *resolved*.
5. **Admin -> Matches** shows match scores (Name 35, Category 20, Description 20, Location 15, Date 10).

## Folder structure

```
lost-and-found/
├── index.html          Home (hero, steps, browse, categories, FAQ, contact)
├── lost-items.html     Search approved lost reports
├── found-items.html    Search approved found reports
├── submit-report.html  Report form (needs sign in)
├── my-reports.html     My reports, matches and claims (needs sign in)
├── admin.html          Officer dashboard
├── SETUP.md            One-time Supabase + EmailJS setup
├── supabase/schema.sql Tables + security rules (paste in Supabase SQL Editor)
├── contact.html
├── privacy.html
├── terms.html
├── css/style.css       All styling
└── js/
    ├── config.js       Your Supabase + EmailJS keys
    ├── store.js        Data layer (Supabase) + rejection email + match scoring
    ├── layout.js       Header, footer, toast, modal
    ├── auth.js         Sign in / create account
    ├── browse.js       Search, filters, pagination, claim form
    ├── reports.js      Submit report + My reports & claims
    ├── admin.js        Officer dashboard
    └── home.js         FAQ accordion
```

## How data is stored

Users, reports, claims and photos are saved in a free **Supabase** project (Postgres database,
login and file storage). Security rules in `supabase/schema.sql` make sure only the admin can
approve or reject reports, and only approved reports are public.

## Deploy on GitHub Pages

```bash
cd lost-and-found
git init
git add .
git commit -m "Lost and Found website"
git branch -M main
git remote add origin https://github.com/<your-username>/lost-and-found.git
git push -u origin main
```

Then on GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch →
Branch: main / (root) → Save**. The site goes live at
`https://<your-username>.github.io/lost-and-found/`.

(Netlify or Vercel also work: just drag and drop the folder.)

## Notes

- Photos on the home page load from the original website's image links, so you need internet for them.
  To make it work offline, download the images into an `assets/` folder and change the `src` paths.
- Fonts (Fraunces, Inter) load from Google Fonts. Without internet the browser uses a default font.
