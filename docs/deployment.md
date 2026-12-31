# Putting it live

Do these in order. Try everything on a separate Supabase project and Razorpay Test Mode first.

1. **Database backup.** Done on 26 December 2026, before the update. Take a fresh one before any later change (Supabase: Database, Backups; or `supabase db dump`).
2. **Database updates.** Done on 26 December 2026: the hosted project has `202612260001` to `202612260005`. It records every file under its own version number, so before you ever use `supabase db push`, compare `supabase migration list` and mark all existing files as applied with `supabase migration repair --status applied <version>`. Otherwise it tries to apply them again.
   Still to run: `202612310001_buy_only_store.sql`, which stops anyone registering as a seller and updates four help answers.
3. **Set the variables in Vercel** (names in `.env.example`). Server-only values must never start with `NEXT_PUBLIC_`.
4. **Supabase sign-in:** set the site address and `https://<domain>/auth/callback` as a redirect. Turn on Google and phone only when their providers are set up. Connect an email sender so confirmation emails arrive.
5. **Razorpay:** follow [razorpay-setup.md](razorpay-setup.md).
6. **Release unpaid stock every 5 minutes.** In the Supabase SQL editor, with the `pg_cron` extension on:
   ```sql
   select cron.schedule('release-unpaid-orders','*/5 * * * *',$$select public.expire_unpaid_orders()$$);
   ```
   Or call `GET /api/cron/expire-orders` with `Authorization: Bearer <CRON_SECRET>` from any scheduler.
7. **First owner:** sign up in the store, then run `insert into store_admins(user_id) select id from auth.users where email='<owner email>';` They then sign in at `/admin/login`. For its password reset email, add `<site>/auth/callback` to the redirect URLs in Supabase Auth.
8. **In admin:** delivery areas, delivery charges, pay on delivery rules, categories, home page, then products. Real delivery days and charges are the owner's decision; the defaults are examples.
9. **Have the terms, privacy and returns pages checked** by someone qualified, and add the registered business name, address and grievance contact.
10. **Place one real order for a small amount**, refund it, and check the emails.

## If something goes wrong

- **Bad release:** in Vercel, promote the previous deployment. If that is a version from before the marketplace, its pages open but its checkout cannot save orders, because the database now accepts orders only from the server.
- **Bad data:** restore the Supabase backup. A restore loses orders placed after it, so compare with Razorpay's payment list and re-send missing webhooks from the Razorpay dashboard.
- **Practise a restore** to a spare project before launch, then every three months. Storage files (photos, seller documents) are not in the database backup: copy the buckets separately.
- **Order says unpaid but money was taken:** open the payment in Razorpay and re-send its webhook. The order updates, or a refund is queued if it had expired.
- **Leaked key:** make a new one at the provider, replace it in Vercel, redeploy, then delete the old one.

## Watch

Failed rows in Refunds, failed emails on the order page, `next` errors in Vercel logs, and "Searches that found nothing" in reports.
