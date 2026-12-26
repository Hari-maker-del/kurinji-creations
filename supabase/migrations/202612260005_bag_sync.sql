-- Replaces a signed-in shopper's saved bag in one step, so two devices never leave half a bag behind.
create function public.save_bag(p_items jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to save your bag.' using errcode='42501'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)>100 then raise exception 'Your bag could not be saved.'; end if;
  delete from public.cart_items where user_id=auth.uid();
  insert into public.cart_items(user_id,product_id,variant_id,quantity,saved_for_later)
  select auth.uid(),p.id,v.id,greatest(1,least(max((e->>'quantity')::int),10)),bool_and(coalesce((e->>'saved')::boolean,false))
  from jsonb_array_elements(p_items) e join public.products p on p.id=(e->>'product_id')::uuid
  left join public.product_variants v on v.id=nullif(e->>'variant_id','')::uuid and v.product_id=p.id
  group by p.id,v.id;
end $$;
revoke all on function public.save_bag(jsonb) from public,anon,authenticated;
grant execute on function public.save_bag(jsonb) to authenticated,service_role;

-- Coupons the store chooses to advertise in the bag. Codes without is_public stay private (influencers, apologies).
alter table public.promo_codes add column if not exists is_public boolean not null default false;
create function public.public_offers() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('code',code,'description',description,'discount_type',discount_type,'discount_value',discount_value,'min_order_paise',min_order_paise,'max_discount_paise',max_discount_paise) order by min_order_paise),'[]')
  from (select * from public.promo_codes where is_public and is_active and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now()) and (usage_limit is null or usage_count<usage_limit) limit 5) c $$;
revoke all on function public.public_offers() from public;
grant execute on function public.public_offers() to anon,authenticated,service_role;

-- Guest orders join an account once its owner verifies the same mobile number.
create function public.claim_my_orders() returns integer language plpgsql security definer set search_path='' as $$
declare n int; ph text:=public.phone10(auth.jwt()->>'phone');
begin
  if auth.uid() is null or length(coalesce(ph,''))<>10 then return 0; end if;
  update public.store_orders set user_id=auth.uid() where user_id is null and public.phone10(phone)=ph;
  get diagnostics n=row_count; return n;
end $$;
revoke all on function public.claim_my_orders() from public,anon;
grant execute on function public.claim_my_orders() to authenticated,service_role;
