-- The store sells only its own products. Nobody can register as a seller, and the help answers no longer mention sellers.
-- The sellers table stays: its one house row is the store itself, and products and orders point to it.
-- To take sellers again: grant execute on function public.apply_as_seller(jsonb) to authenticated;
revoke execute on function public.apply_as_seller(jsonb) from public,anon,authenticated;

-- Only the original wording is replaced, so answers edited in admin are left alone.
update public.site_faqs set answer='Yes, until we pack it. Open the order and choose Cancel item. If you paid online, the refund goes back to the same card, UPI or account.'
  where answer='Yes, until the seller packs it. Open the order and choose Cancel item. If you paid online, the refund goes back to the same card, UPI or account.';
update public.site_faqs set answer='On products marked for customising, choose Request a custom version on the product page. Your request reaches us with the order.'
  where answer='On products marked for customising, choose Request a custom version on the product page. Your request goes to the seller with the order.';
update public.site_faqs set answer='Enter your PIN code on any product page to see the expected dates.'
  where answer='Enter your PIN code on any product page to see the expected dates. Items from different sellers can arrive in separate parcels.';
update public.site_faqs set answer='We start the refund once we have received and checked the item. Banks then usually take 5 to 7 working days.'
  where answer='We start the refund once the seller has received and checked the item. Banks then usually take 5 to 7 working days.';
