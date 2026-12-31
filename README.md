# Motovance shop

Product catalogue, cart, cash-on-delivery orders and an admin page.
React site on Cloudflare's free tier, with a free Supabase database.

**[How it works](docs/HOW-IT-WORKS.md)** explains orders, the admin panel, security and where to change things.

## Try it on this computer

    npm install
    npm run dev

Without Supabase keys it runs in preview: orders and edits stay in your browser.
The admin page is at `/admin`.

## Go live

**1. Create the database.** Make a free project at supabase.com. In **SQL Editor**, run
`supabase/schema.sql`, then `supabase/seed.sql` (27 products and 12 packages).

**2. Turn off public sign-ups.** In **Authentication > Sign In / Providers**, disable new user sign-ups.

**3. Make yourself admin.** In **Authentication > Users**, add a user with your email and a strong password.
Then run this in SQL Editor with your email:

    insert into public.admins select id from auth.users where email = 'you@example.com';

**4. Connect the shop.** Copy `.env.example` to `.env.local` and fill in the project URL and
publishable key. Never use the secret or service_role key.

**5. Publish.** This builds the site and uploads it to your free Cloudflare account:

    npm run build
    npx wrangler deploy

Run both again after changing code. Prices, stock and products change instantly from `/admin`, with no redeploy.

## Good to know

- Supabase pauses free projects after a week without activity. Resume it from the Supabase dashboard.
- Free projects have no automatic backups. Export your orders from time to time.
- Order alerts work while `/admin` is open in a tab. Press **Turn on alerts** once for sound and pop-ups. Nothing is sent when it is closed.
- Vercel's free plan does not allow commercial sites. `vercel.json` is there if you ever use a paid Vercel plan.
- `npm test` checks the database rules (pricing, order limits, who can see what) and the sales totals.

## Live shop

- Shop: https://motovancebd.com (also www.motovancebd.com and motovance-shop.motovancebd.workers.dev)
- Admin: https://motovancebd.com/admin
- Publish a change: push to `main`. Cloudflare runs the tests, builds the shop and publishes it. See [Publishing](docs/HOW-IT-WORKS.md#publishing).
- `.env.local` connects this folder to the live database. To try things safely, use the `shop-preview` entry in `.claude/launch.json`, which keeps everything in the browser.
