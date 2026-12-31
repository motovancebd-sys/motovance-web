# How the Motovance shop works

## The parts

| Part | What it does | Where |
|---|---|---|
| Website | Shop pages and the admin panel, a React app | `src/`, `public/` |
| Cloudflare Workers | Hosts the website files and the domain | `wrangler.jsonc` |
| Supabase | Stores products, orders and uploaded photos, and handles admin sign-in | `supabase/` |

There is no server of our own. The customer's browser loads the website from Cloudflare, then talks
to Supabase directly. Rules inside the database decide what each person may read or change.

```mermaid
flowchart LR
  C[Customer] --> W[Website on Cloudflare]
  A[Shop admin] --> W
  W -->|read products, place order| S[(Supabase)]
  W -->|admin sign-in, orders, prices| S
```

## What a customer does

1. Browses or searches products. A product without a price shows "Price on request" and can still be ordered.
2. Adds products to the cart and enters name, mobile number, address and district.
3. Places the order and gets an order number, starting from #1001. Payment is cash on delivery.

The browser sends only product ids and quantities. The database function `place_order` then:

- looks up each price itself, so nobody can change a price from their browser
- checks the mobile number (11 digits, `01...`), the address and the quantities (1 to 50)
- refuses products that are hidden or out of stock
- allows at most 5 orders per hour from one number
- saves a repeated click or retry only once

Each order keeps the product names and prices from that moment. Later price changes do not alter it.

## What the admin does

Open `/admin` and sign in.

**Orders.** Each order moves through these steps:

```mermaid
flowchart LR
  new --> confirmed --> shipped --> delivered
  new --> cancelled
  confirmed --> cancelled
```

- Add the delivery charge, and any missing item price, to get the cash to collect.
- **Call** and **WhatsApp** contact the customer. WhatsApp opens with a message ready; you press send.
- **Copy for courier** copies the address and cash amount for a booking form.
- With `/admin` open in a tab, new orders are checked for about every 20 seconds. **Turn on alerts** adds
  a sound and a pop-up. Nothing is sent while the page is closed.

**Products.** Change prices, stock, visibility, details and photos. Changes are live at once, with no publishing.
Prices are in whole taka. Photos are made smaller before upload.

**Packages.** A package is a normal product in the **Packages** category, so it is priced, hidden and ordered the same way.
The first line of its description shows on its card, and the home page shows the first six packages. Line breaks typed in
a description show in the shop.

**Sales.** Totals by period, using Bangladesh time. They count product money only, without delivery charges,
and leave out cancelled orders.

## Who can see what

| | Visitor | Admin |
|---|---|---|
| Visible products | Read | Read, add, edit |
| Hidden products | No | Read, edit |
| Orders and customer details | No, can only place one | Read; edit status, delivery charge and item prices |
| Photos | View | Upload |

An admin is a Supabase user whose id is in the `admins` table. Row-level security in
`supabase/schema.sql` enforces all of this, so hiding a button is never the only protection.

## Keys and passwords

- `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (the publishable key) end up in the website. That is normal and
  safe, because the database rules above protect the data.
- Never put the Supabase secret key, `service_role` key, database password or admin password in this repository.
- `.env.local` is ignored by git and stays on your computer.

## Where to change things

| To change | Edit |
|---|---|
| WhatsApp number, categories | `src/util.ts` |
| Shop pages | `src/Shop.tsx` |
| Admin panel | `src/Admin.tsx`, `src/Sales.tsx` |
| New-order alerts | `src/alerts.ts` |
| All reading and saving of data | `src/api.ts` |
| Colours and layout | `src/style.css` |
| Domain | `wrangler.jsonc` |
| Database rules | `supabase/schema.sql` (then apply the change in Supabase's SQL Editor) |

`src/products.json` and `supabase/seed.sql` are only the starting product list. Edit real products in `/admin`.

## Working on the code safely

| Command | Data |
|---|---|
| `npm run dev` without `.env.local` | Preview: everything stays in your browser |
| `npm run dev` with `.env.local` | **The live shop's real orders and products** |
| `VITE_SUPABASE_URL= VITE_SUPABASE_KEY= npm run dev` | Preview, even with `.env.local` |

`npm test` runs the database rules in a temporary local database, plus the sales and order calculations.
It never touches the live shop.

## Publishing

Every push to `main` on GitHub publishes the shop by itself:

```mermaid
flowchart LR
  P[Push to main] --> T[npm test] --> B[npm run build] --> D[npx wrangler deploy] --> L[motovancebd.com]
```

If a test or the build fails, publishing stops and the current shop stays online.

- **See progress:** Cloudflare, **Workers & Pages > motovance-shop > Deployments**.
- **Settings:** the same page, **Settings > Builds**. `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` are stored there
  as build variables. A build without them stops on purpose, because that shop could not take orders.
- **By hand, if ever needed:** `npm run build`, then `npx wrangler deploy`, on a computer with `.env.local`.
- **Other branches** get a preview copy that uses the live database, so a test order there is a real order.

Prices, stock and products don't need publishing. Change them in `/admin`.

## If something goes wrong

- **Shop says products can't load or orders fail:** check that the Supabase project isn't paused. Free projects
  pause after a week without activity; resume it in the Supabase dashboard.
- **A bad version was published:** in Cloudflare, open **Workers & Pages > motovance-shop > Deployments** and roll back.
- **Lost data:** the free Supabase plan has no automatic backups, so export orders from time to time.
