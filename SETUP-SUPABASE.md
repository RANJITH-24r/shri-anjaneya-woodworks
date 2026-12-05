# Supabase Setup Guide — Shri Anjaneya Woodworks

Follow these 5 quick steps so that **customer quote requests** (with inspiration photos) and **your uploaded woodwork photos** sync automatically between your GitHub Pages website and your laptop/phone:

## 1. Create a Free Supabase Project
1. Go to [supabase.com](https://supabase.com) and sign in with GitHub.
2. Click **New Project**, choose a project name (e.g. `shri-anjaneya-woodworks`), set a database password, and pick the closest region (e.g. **Mumbai - ap-south-1**).
3. Wait ~1 minute for the database to finish provisioning.

## 2. Run the Database & Storage Setup SQL
1. In your Supabase dashboard sidebar, open **SQL Editor** → **New Query**.
2. Open `supabase-setup.sql` from this folder, copy everything, paste it into the SQL Editor, and click **Run**.
3. You should see `Success. No rows returned`. This creates:
   - `uploaded_works` table
   - `quote_requests` table
   - `woodworks-media` image storage bucket
   - Security policies so customers can only view your gallery and submit quotes, while **only you** can upload/delete works or read quote inquiries.

## 3. Create Your Owner Login (Important!)
1. Go to **Authentication** → **Users** → click **Add user** → **Create new user**.
2. Enter your email and a strong password (and check **Auto Confirm User**). This is what you will use to sign into `workshop-upload.html`.
3. Next, go to **Authentication** → **Sign In / Providers** → **Email** (or **User Signups** settings) and **disable "Allow new users to sign up"** so strangers cannot create accounts.

## 4. Paste Your Supabase Keys into `supabase-config.js`
1. In Supabase, go to **Project Settings** (gear icon) → **Data API / API Keys** (or **API**).
2. Copy your **Project URL** (looks like `https://abcdefghijkl.supabase.co`) and your **anon / publishable public key**.
3. Open `supabase-config.js` in this folder and paste them in:
   ```js
   window.SHRI_ANJANEYA_CONFIG = {
     SUPABASE_URL: 'https://your-project-id.supabase.co',
     SUPABASE_ANON_KEY: 'your-anon-public-key',
     STORAGE_BUCKET: 'woodworks-media',
     SHOP_WHATSAPP: '919949279918',
     QUOTE_WEBHOOK_URL: ''
   };
   ```

## 5. Push to GitHub Pages
- Commit and push your folder to GitHub and enable **Settings → Pages**.
- Customers visiting your live site can browse works and submit quote requests (with photos) from any phone.
- You can open `https://your-username.github.io/your-repo/workshop-upload.html` from your laptop or phone, sign in with your owner email & password, view all customer quotes, and upload new woodwork photos live!
