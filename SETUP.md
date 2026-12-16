# Setup (about 15 minutes)

You need two free accounts: **Supabase** (database, login, photos) and **EmailJS** (rejection emails).
No card is asked by either.

## 1. Supabase

1. Go to supabase.com, sign up, press **New project** (any name, pick a database password, region near you). Wait 1-2 minutes.
2. **Turn off email confirmation** (you chose no verification):
   Authentication -> Sign In / Providers -> Email -> switch **Confirm email** OFF -> Save.
3. Open **SQL Editor** -> New query -> paste the whole file `supabase/schema.sql` -> **Run**.
   It should say "Success". This creates all tables, photo storage and the security rules.
4. Open **Project Settings -> API**. Copy the **Project URL** and the **anon public** key into `js/config.js`.
   Never use the `service_role` key.

## 2. Make the admin

1. Open the website and **Create an account** with the admin's email.
2. In Supabase **SQL Editor** run (use the admin's real email):

   ```sql
   update public.profiles set role = 'admin' where email = 'ADMIN_EMAIL_HERE';
   ```
3. Sign out and sign in again. The **Admin dashboard** button now appears.

## 3. EmailJS (rejection emails)

1. Sign up at emailjs.com -> **Email Services -> Add New Service** (Gmail is easiest) -> connect -> copy the **Service ID**.
2. **Email Templates -> Create New Template**. Set:
   - **To Email:** `{{to_email}}`
   - **Subject:** `Your Lost & Found report was not accepted ({{report_ref}})`
   - **Content:**

     ```
     Hello {{to_name}},

     Your report "{{item_name}}" (reference {{report_ref}}) was not accepted because {{reason_text}}

     Reason: {{reason_title}}
     Note from the officer: {{admin_note}}

     You can submit a new report with more accurate details.

     Lost & Found team
     ```
   Save and copy the **Template ID**.
3. **Account -> General** -> copy the **Public Key**.
4. Put all three into `js/config.js`.

## 4. Run it

Open the folder in VS Code and use Live Server (or deploy to Netlify / GitHub Pages).
Check: sign up as a normal user -> submit a report -> it is **Pending** and not public ->
sign in as admin -> **Admin** -> Approve (it goes public) or Reject (pick the reason, the user gets the email).

## Notes

- Admin can also look at all data in Supabase: **Table Editor** (like Excel) or **SQL Editor**,
  e.g. `select * from reports where status = 'pending';`
- Contact details of a report are in a separate private table, never visible to the public.
- EmailJS free plan: 200 emails per month. Supabase free projects pause after about a week of no use; press Restore in the dashboard if that happens.
- Claim "proof" files: only the file names are saved, the files themselves are not uploaded (same as before).
