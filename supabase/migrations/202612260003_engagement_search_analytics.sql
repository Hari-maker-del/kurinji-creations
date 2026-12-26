-- Customer accounts, reviews, questions, support, content, advertising, search and reporting.
create table public.addresses (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, label text not null default 'Home', name text not null, phone text not null,
  line1 text not null, line2 text, city text not null, state text not null, pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'), is_default boolean not null default false, created_at timestamptz not null default now()
);
create index addresses_user_idx on public.addresses(user_id);
create table public.cart_items (
  user_id uuid not null references auth.users(id) on delete cascade, product_id uuid not null references public.products(id) on delete cascade, variant_id uuid references public.product_variants(id) on delete cascade,
  quantity int not null check (quantity between 1 and 10), saved_for_later boolean not null default false, updated_at timestamptz not null default now()
);
create unique index cart_items_line_idx on public.cart_items(user_id,product_id,coalesce(variant_id,'00000000-0000-0000-0000-000000000000'));
create table public.wishlists (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, name text not null check (length(name) between 1 and 60), is_shared boolean not null default false, share_token uuid not null default gen_random_uuid() unique, created_at timestamptz not null default now()
);
create index wishlists_user_idx on public.wishlists(user_id);
create table public.wishlist_items (wishlist_id uuid not null references public.wishlists(id) on delete cascade,product_id uuid not null references public.products(id) on delete cascade,price_when_added integer,created_at timestamptz not null default now(),primary key(wishlist_id,product_id));
create index wishlist_items_product_idx on public.wishlist_items(product_id);
create table public.stock_alerts (user_id uuid not null references auth.users(id) on delete cascade,product_id uuid not null references public.products(id) on delete cascade,created_at timestamptz not null default now(),primary key(user_id,product_id));
-- Tells shoppers when a wishlisted price drops, or something they asked about is back.
create function public.product_alerts() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if public.effective_price(new)<public.effective_price(old) then
    insert into public.notifications(user_id,title,body,href) select distinct w.user_id,'Price drop: '||new.name,'Now ₹'||(public.effective_price(new)/100),'/products/'||new.slug
    from public.wishlist_items i join public.wishlists w on w.id=i.wishlist_id left join public.notification_preferences n on n.user_id=w.user_id where i.product_id=new.id and coalesce(n.price_drops,true) and public.effective_price(new)<coalesce(i.price_when_added,2147483647);
  end if;
  if old.stock_quantity=0 and new.stock_quantity>0 then
    with gone as (delete from public.stock_alerts a where a.product_id=new.id returning user_id)
    insert into public.notifications(user_id,title,body,href) select g.user_id,new.name||' is back in stock',null,'/products/'||new.slug from gone g left join public.notification_preferences n on n.user_id=g.user_id where coalesce(n.back_in_stock,true);
  end if;
  if new.stock_quantity<=new.low_stock_threshold and old.stock_quantity>new.low_stock_threshold then
    perform public.notify_user((select owner_user_id from public.sellers where id=new.seller_id),'Low stock: '||new.name,new.stock_quantity||' left','/seller/inventory');
  end if;
  return null;
end $$;
create trigger products_alerts after update of price_paise,sale_price_paise,stock_quantity on public.products for each row execute function public.product_alerts();

---------------------------------------------------------------- reviews and questions
create table public.product_reviews (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, item_id uuid not null unique references public.store_order_items(id) on delete cascade,
  author text not null, rating int not null check (rating between 1 and 5), title text, body text, photos text[] not null default '{}', status text not null default 'published' check (status in ('published','held','removed')),
  seller_reply text, helpful_count int not null default 0, report_count int not null default 0, created_at timestamptz not null default now()
);
create index product_reviews_product_idx on public.product_reviews(product_id,status,created_at desc);
create table public.review_votes (review_id uuid not null references public.product_reviews(id) on delete cascade,user_id uuid not null references auth.users(id) on delete cascade,kind text not null check (kind in ('helpful','report')),reason text,created_at timestamptz not null default now(),primary key(review_id,user_id,kind));
create function public.refresh_ratings() returns trigger language plpgsql security definer set search_path='' as $$
declare pid uuid:=coalesce(new.product_id,old.product_id); sid uuid;
begin
  perform set_config('kc.internal','on',true);
  update public.products p set (rating_avg,rating_count)=(select round(avg(rating),2),count(*) from public.product_reviews where product_id=pid and status='published') where id=pid returning seller_id into sid;
  perform set_config('kc.internal','',true);
  update public.sellers set (rating_avg,rating_count)=(select round(avg(r.rating),2),count(*) from public.product_reviews r join public.products p on p.id=r.product_id where p.seller_id=sid and r.status='published') where id=sid;
  return null;
end $$;
create trigger product_reviews_ratings after insert or update of rating,status or delete on public.product_reviews for each row execute function public.refresh_ratings();
create function public.submit_review(p_item uuid,p_rating int,p_title text,p_body text,p_photos text[] default '{}') returns uuid language plpgsql security definer set search_path='' as $$
declare it public.store_order_items%rowtype; o public.store_orders%rowtype; rid uuid; held boolean;
begin
  select * into it from public.store_order_items where id=p_item; select * into o from public.store_orders where id=it.order_id;
  if auth.uid() is null or o.user_id is distinct from auth.uid() then raise exception 'You can review items you have bought.' using errcode='42501'; end if;
  if it.delivered_at is null then raise exception 'You can review this item after it is delivered.'; end if;
  if it.product_id is null then raise exception 'This product is no longer listed.'; end if;
  held:=coalesce(p_title,'')||coalesce(p_body,'') ~* '(https?://|www\.|\m[0-9]{10}\M|whats ?app|telegram)';
  insert into public.product_reviews(product_id,user_id,item_id,author,rating,title,body,photos,status) values(it.product_id,auth.uid(),it.id,split_part(o.customer_name,' ',1),p_rating,nullif(left(trim(p_title),120),''),nullif(left(trim(p_body),2000),''),coalesce(p_photos,'{}'),case when held then 'held' else 'published' end)
  on conflict(item_id) do update set rating=excluded.rating,title=excluded.title,body=excluded.body,photos=excluded.photos,status=case when public.product_reviews.status='removed' then 'removed' else excluded.status end returning id into rid;
  return rid;
end $$;
create function public.vote_review(p_review uuid,p_kind text,p_reason text default null) returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to do this.'; end if;
  insert into public.review_votes values(p_review,auth.uid(),p_kind,left(p_reason,200)) on conflict do nothing;
  if found then update public.product_reviews set helpful_count=helpful_count+(p_kind='helpful')::int,report_count=report_count+(p_kind='report')::int,status=case when p_kind='report' and report_count>=2 and status='published' then 'held' else status end where id=p_review; end if;
end $$;
create function public.moderate_review(p_review uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$
begin perform public.require_perm('support'); update public.product_reviews set status=p_status where id=p_review; perform public.audit(p_status,'product_reviews',p_review::text); end $$;
create function public.reply_review(p_review uuid,p_reply text) returns void language plpgsql security definer set search_path='' as $$
begin
  update public.product_reviews r set seller_reply=nullif(left(trim(p_reply),1000),'') from public.products p where r.id=p_review and p.id=r.product_id and (p.seller_id=public.my_seller_id() or public.has_perm('support'));
  if not found then raise exception 'Review not found.'; end if;
end $$;
create table public.product_questions (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, question text not null check (length(question) between 5 and 500), answer text, answered_at timestamptz, is_hidden boolean not null default false, created_at timestamptz not null default now()
);
create index product_questions_product_idx on public.product_questions(product_id);
create function public.answer_question(p_id uuid,p_answer text) returns void language plpgsql security definer set search_path='' as $$
declare q record;
begin
  update public.product_questions x set answer=left(trim(p_answer),1000),answered_at=now() from public.products p where x.id=p_id and p.id=x.product_id and (p.seller_id=public.my_seller_id() or public.has_perm('support')) and length(trim(p_answer))>1 returning x.user_id,p.name,p.slug into q;
  if not found then raise exception 'Question not found.'; end if;
  perform public.notify_user(q.user_id,'Your question was answered',q.name,'/products/'||q.slug||'#questions');
end $$;

---------------------------------------------------------------- support
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(), ticket_number bigint generated always as identity(start with 1) unique, user_id uuid not null references auth.users(id) on delete cascade, order_id uuid references public.store_orders(id) on delete set null,
  topic text not null check (topic in ('order','delivery','return','refund','payment','product','account','seller','other')), subject text not null check (length(subject) between 3 and 150),
  status text not null default 'open' check (status in ('open','waiting_customer','resolved')), priority text not null default 'normal' check (priority in ('normal','high','urgent')), assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index support_tickets_user_idx on public.support_tickets(user_id); create index support_tickets_queue_idx on public.support_tickets(status,priority,updated_at);
create table public.ticket_messages (id uuid primary key default gen_random_uuid(),ticket_id uuid not null references public.support_tickets(id) on delete cascade,author_id uuid references auth.users(id) on delete set null,from_staff boolean not null default false,body text not null check (length(body) between 1 and 4000),created_at timestamptz not null default now());
create index ticket_messages_ticket_idx on public.ticket_messages(ticket_id,created_at);
create function public.open_ticket(p_topic text,p_subject text,p_body text,p_order uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare tid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to contact support.'; end if;
  if p_order is not null and not public.owns_order(p_order) then raise exception 'Order not found.'; end if;
  if (select count(*) from public.support_tickets where user_id=auth.uid() and created_at>now()-interval '1 day')>=10 then raise exception 'You have opened several requests today. Reply in one of them instead.'; end if;
  insert into public.support_tickets(user_id,order_id,topic,subject,priority) values(auth.uid(),p_order,p_topic,trim(p_subject),case when p_topic in('refund','payment') then 'high' else 'normal' end) returning id into tid;
  insert into public.ticket_messages(ticket_id,author_id,body) values(tid,auth.uid(),trim(p_body));
  return tid;
end $$;
create function public.reply_ticket(p_ticket uuid,p_body text,p_resolve boolean default false) returns void language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype; staff boolean:=public.has_perm('support');
begin
  select * into t from public.support_tickets where id=p_ticket for update;
  if t.id is null or (not staff and t.user_id is distinct from auth.uid()) then raise exception 'Request not found.' using errcode='42501'; end if;
  staff:=staff and t.user_id is distinct from auth.uid();
  insert into public.ticket_messages(ticket_id,author_id,from_staff,body) values(p_ticket,auth.uid(),staff,trim(p_body));
  update public.support_tickets set status=case when staff and p_resolve then 'resolved' when staff then 'waiting_customer' else 'open' end,assigned_to=case when staff then coalesce(assigned_to,auth.uid()) else assigned_to end,updated_at=now() where id=p_ticket;
  if staff then perform public.notify_user(t.user_id,'Support replied: '||t.subject,left(trim(p_body),140),'/account/support/'||t.id); end if;
end $$;

---------------------------------------------------------------- content and marketing
create table public.home_banners (id uuid primary key default gen_random_uuid(),title text not null,body text,image_url text,cta_label text not null default 'Shop now',href text not null default '/shop' check (href ~ '^/'),sort_order int not null default 0,is_active boolean not null default true,starts_at timestamptz,ends_at timestamptz,created_at timestamptz not null default now());
create table public.home_sections (id uuid primary key default gen_random_uuid(),title text not null,kind text not null check (kind in ('new','trending','bestsellers','featured','deals','category','products')),category_id uuid references public.product_categories(id) on delete cascade,product_ids uuid[] not null default '{}',sort_order int not null default 0,is_active boolean not null default true);
insert into public.home_sections(title,kind,sort_order) values('New in','new',10),('On offer','deals',20),('Picked by the studio','featured',30),('Most bought','bestsellers',40);
insert into public.home_sections(title,kind,category_id,sort_order) select 'Jewellery','category',id,50 from public.product_categories where slug='jewellery';
insert into public.home_sections(title,kind,category_id,sort_order) select 'For your phone and desk','category',id,60 from public.product_categories where slug='mobile-and-tech';
insert into public.store_settings(key,value) values('announcement','{"text":"","href":""}') on conflict do nothing;
create table public.newsletter_subscribers (email text primary key check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email)<255),created_at timestamptz not null default now(),unsubscribed_at timestamptz);
create table public.ad_campaigns (
  id uuid primary key default gen_random_uuid(), seller_id uuid not null references public.sellers(id) on delete cascade, product_id uuid not null references public.products(id) on delete cascade,
  budget_paise int not null check (budget_paise>=10000), cost_per_click_paise int not null check (cost_per_click_paise between 100 and 10000), spent_paise int not null default 0, status text not null default 'pending' check (status in ('pending','active','paused','ended','rejected')),
  starts_at timestamptz not null default now(), ends_at timestamptz, impressions int not null default 0, clicks int not null default 0, created_at timestamptz not null default now()
);
create index ad_campaigns_active_idx on public.ad_campaigns(status,product_id);
create function public.save_campaign(p_product uuid,p_budget int,p_cpc int,p_ends timestamptz) returns uuid language plpgsql security definer set search_path='' as $$
declare i uuid;
begin
  if not exists(select 1 from public.products where id=p_product and seller_id=public.my_seller_id() and approval_status='approved') then raise exception 'Choose one of your approved products.'; end if;
  insert into public.ad_campaigns(seller_id,product_id,budget_paise,cost_per_click_paise,ends_at) values(public.my_seller_id(),p_product,p_budget,p_cpc,p_ends) returning id into i; return i;
end $$;
create function public.set_campaign_status(p_id uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$
declare c public.ad_campaigns%rowtype;
begin
  select * into c from public.ad_campaigns where id=p_id for update;
  if public.has_perm('marketing') then if p_status not in('active','rejected','paused','ended') then raise exception 'Unknown status.'; end if;
  elsif c.seller_id=public.my_seller_id() and ((c.status='active' and p_status in('paused','ended')) or (c.status='paused' and p_status in('active','ended'))) then null;
  else raise exception 'You cannot change this campaign.' using errcode='42501'; end if;
  update public.ad_campaigns set status=p_status where id=p_id;
end $$;
create table public.ad_clicks (campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,visitor text not null,day date not null default current_date,primary key(campaign_id,visitor,day));
-- One charge per visitor per day; spend comes out of the seller's settlement balance.
create function public.record_ad_click(p_id uuid,p_visitor text) returns void language plpgsql security definer set search_path='' as $$
declare c public.ad_campaigns%rowtype;
begin
  select * into c from public.ad_campaigns where id=p_id and status='active' for update;
  if c.id is null or length(coalesce(p_visitor,''))<16 then return; end if;
  insert into public.ad_clicks(campaign_id,visitor) values(p_id,p_visitor) on conflict do nothing; if not found then return; end if;
  update public.ad_campaigns set clicks=clicks+1,spent_paise=spent_paise+cost_per_click_paise,status=case when spent_paise+cost_per_click_paise*2>budget_paise then 'ended' else status end where id=p_id;
  insert into public.seller_ledger(seller_id,kind,amount_paise) values(c.seller_id,'ad_spend',-c.cost_per_click_paise);
end $$;

---------------------------------------------------------------- search
create table public.search_synonyms (term text primary key check (term=lower(term)),means text not null);
insert into public.search_synonyms values ('goggles','sunglasses'),('shades','sunglasses'),('specs','sunglasses'),('purse','handbags'),('hand bag','handbags'),('jhumka','earrings'),('jhumki','earrings'),('studs','earrings'),('jimikki','earrings'),('kolusu','anklets'),('payal','anklets'),('bangle','bracelets'),('kada','bracelets'),('mangalsutra','necklaces'),('neckpiece','necklaces'),('mobile cover','phone cases'),('phone cover','phone cases'),('mobile case','phone cases'),('back cover','phone cases'),('tempered glass','screen protectors'),('timepiece','watches'),('stole','scarves'),('dupatta','scarves'),('hairband','hair bands'),('jewelry','jewellery'),('keyring','keychains');
create table public.search_log (id bigint generated always as identity primary key,term text not null,results int not null,created_at timestamptz not null default now());
create index search_log_term_idx on public.search_log(created_at desc,term);
-- Loads pg_trgm first: a role that is not a superuser may only name its settings once the library is loaded.
do $$ begin perform extensions.word_similarity('a','b'); end $$;
-- Returns matching ids with a relevance score. Exact words first, then close spellings.
create function public.match_products(p_term text) returns table(id uuid,score double precision) language plpgsql stable security definer set search_path='' set pg_trgm.word_similarity_threshold=0.45 as $$
declare t text:=lower(trim(regexp_replace(coalesce(p_term,''),'\s+',' ','g'))); syn text; tq tsquery;
begin
  select means into syn from public.search_synonyms s where t=s.term or t like '%'||s.term||'%' order by length(s.term) desc limit 1;
  tq:=websearch_to_tsquery('english',t)||websearch_to_tsquery('simple',t); if syn is not null then tq:=tq||websearch_to_tsquery('english',syn); end if;
  return query select p.id,ts_rank(p.search,tq)+1 from public.products p where p.search @@ tq;
  if not found then
    return query select p.id,greatest(extensions.word_similarity(t,p.name),coalesce((select extensions.word_similarity(t,c.name) from public.product_categories c where c.id=p.category_id),0),coalesce((select extensions.word_similarity(t,b.name) from public.brands b where b.id=p.brand_id),0))::double precision s
    from public.products p where t operator(extensions.<%) p.name or p.category_id in(select c.id from public.product_categories c where t operator(extensions.<%) c.name) or p.brand_id in(select b.id from public.brands b where t operator(extensions.<%) b.name);
  end if;
end $$;
create function public.search_products(f jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare cats uuid[]; res jsonb; lim int:=least(greatest(coalesce((f->>'limit')::int,24),1),60); off int:=greatest(coalesce((f->>'offset')::int,0),0); t text:=nullif(trim(f->>'q'),''); srt text:=coalesce(f->>'sort','relevance');
begin
  if f->>'category' is not null then select array_agg(c.id) into cats from public.product_categories c where c.slug=f->>'category' or c.parent_id=(select x.id from public.product_categories x where x.slug=f->>'category'); cats:=coalesce(cats,'{}'); end if;
  with hit as materialized (select * from public.match_products(t) where t is not null),
  base as materialized (
    select p.*,public.effective_price(p) eff,greatest(coalesce(p.compare_at_price_paise,0),p.price_paise) mrp,b.name brand,b.slug brand_slug,s.business_name seller,s.slug seller_slug,c.name category,c.slug category_slug,coalesce(h.score,0) score
    from public.products p join public.sellers s on s.id=p.seller_id and s.status='approved' left join public.brands b on b.id=p.brand_id left join public.product_categories c on c.id=p.category_id left join hit h on h.id=p.id
    where p.is_active and p.approval_status='approved' and (t is null or h.id is not null)
      and (cats is null or p.category_id=any(cats) or exists(select 1 from public.product_category_links l where l.product_id=p.id and l.category_id=any(cats)))
      and (f->'ids' is null or p.id in(select (jsonb_array_elements_text(f->'ids'))::uuid)) and (f->>'seller' is null or s.slug=f->>'seller') and (f->>'audience' is null or p.audience in(f->>'audience','everyone'))
  ),
  facets as (select jsonb_build_object(
     'brands',(select coalesce(jsonb_agg(jsonb_build_object('value',brand_slug,'label',brand,'count',n) order by n desc,brand),'[]') from (select brand_slug,brand,count(*) n from base where brand is not null group by 1,2) x),
     'colours',(select coalesce(jsonb_agg(jsonb_build_object('value',v,'label',initcap(v),'count',n) order by n desc,v),'[]') from (select lower(c2) v,count(distinct id) n from (select id,colour c2 from base union select b.id,v.colour from base b join public.product_variants v on v.product_id=b.id and v.is_active) y where c2 is not null group by 1) x),
     'sizes',(select coalesce(jsonb_agg(jsonb_build_object('value',v,'label',v,'count',n) order by v),'[]') from (select s2 v,count(distinct id) n from (select id,size s2 from base union select b.id,v.size from base b join public.product_variants v on v.product_id=b.id and v.is_active) y where s2 is not null group by 1) x),
     'materials',(select coalesce(jsonb_agg(jsonb_build_object('value',v,'label',material,'count',n) order by n desc,v),'[]') from (select lower(material) v,min(material) material,count(*) n from base where material is not null group by 1) x),
     'sellers',(select coalesce(jsonb_agg(jsonb_build_object('value',seller_slug,'label',seller,'count',n) order by n desc),'[]') from (select seller_slug,seller,count(*) n from base group by 1,2) x),
     'min_price',(select min(eff) from base),'max_price',(select max(eff) from base)) j),
  sel as materialized (select * from base where
     (f->'brand' is null or brand_slug in(select jsonb_array_elements_text(f->'brand'))) and (f->'material' is null or lower(material) in(select jsonb_array_elements_text(f->'material')))
     and (f->'colour' is null or lower(colour) in(select jsonb_array_elements_text(f->'colour')) or exists(select 1 from public.product_variants v where v.product_id=base.id and v.is_active and lower(v.colour) in(select jsonb_array_elements_text(f->'colour'))))
     and (f->'size' is null or size in(select jsonb_array_elements_text(f->'size')) or exists(select 1 from public.product_variants v where v.product_id=base.id and v.is_active and v.size in(select jsonb_array_elements_text(f->'size'))))
     and (f->'sellers' is null or seller_slug in(select jsonb_array_elements_text(f->'sellers')))
     and (f->>'min' is null or eff>=(f->>'min')::int) and (f->>'max' is null or eff<=(f->>'max')::int) and (f->>'rating' is null or rating_avg>=(f->>'rating')::numeric)
     and (f->>'discount' is null or (mrp-eff)*100>=mrp*(f->>'discount')::int) and (coalesce(f->>'in_stock','')<>'1' or stock_quantity>0) and (coalesce(f->>'deals','')<>'1' or eff<mrp) and (coalesce(f->>'featured','')<>'1' or is_featured)),
  page as (select *,row_number() over(order by (stock_quantity>0) desc,
     case srt when 'price_asc' then eff end asc,case srt when 'price_desc' then eff when 'popular' then sold_count*20+view_count when 'discount' then (mrp-eff)*100/greatest(mrp,1) end desc nulls last,case srt when 'rating' then rating_avg end desc nulls last,
     case when srt='relevance' then score end desc,case when srt='relevance' then is_featured end desc,created_at desc,id) rn from sel)
  select jsonb_build_object('total',(select count(*) from sel),'facets',(select j from facets),'items',coalesce((select jsonb_agg(public.product_card(page.id) order by rn) from page where rn>off and rn<=off+lim),'[]')) into res;
  return res;
end $$;
create function public.product_card(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',p.id,'slug',p.slug,'name',p.name,'price_paise',public.effective_price(p),'mrp_paise',greatest(coalesce(p.compare_at_price_paise,0),p.price_paise),'sale_ends_at',case when public.effective_price(p)<p.price_paise then p.sale_ends_at end,
    'stock',p.stock_quantity,'rating',p.rating_avg,'ratings',p.rating_count,'brand',(select name from public.brands where id=p.brand_id),'category',(select name from public.product_categories where id=p.category_id),'colour',p.colour,'material',p.material,
    'has_variants',exists(select 1 from public.product_variants v where v.product_id=p.id and v.is_active),'images',coalesce((select jsonb_agg(image_url order by is_primary desc,sort_order) from (select * from public.product_images i where i.product_id=p.id order by is_primary desc,sort_order limit 2) i),'[]'))
  from public.products p where p.id=p_id and public.product_is_live(p.id) $$;
create function public.suggest_search(p_term text) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
   'categories',coalesce((select jsonb_agg(jsonb_build_object('name',name,'slug',slug)) from (select name,slug from public.product_categories where is_active and (name ilike '%'||p_term||'%' or slug in(select public.make_slug(means) from public.search_synonyms where term like lower(p_term)||'%')) order by length(name) limit 4) x),'[]'),
   'brands',coalesce((select jsonb_agg(jsonb_build_object('name',name,'slug',slug)) from (select name,slug from public.brands where is_active and name ilike '%'||p_term||'%' limit 3) x),'[]'),
   'products',coalesce((select jsonb_agg(public.product_card(m.id) order by m.score desc) from (select x.* from public.match_products(p_term) x where public.product_is_live(x.id) order by x.score desc limit 6) m),'[]')) $$;
create function public.log_search(p_term text,p_results int) returns void language sql security definer set search_path='' as $$ insert into public.search_log(term,results) select lower(left(trim(p_term),80)),p_results where length(trim(p_term))>1 $$;
-- Only terms several searches found results for, so one person's query is never shown to everyone.
create function public.trending_searches() returns text[] language sql stable security definer set search_path='' as $$ select coalesce(array_agg(term),'{}') from (select term from public.search_log where created_at>now()-interval '14 days' and results>0 group by term having count(*)>=3 order by count(*) desc limit 8) x $$;

-- Recommendations from real orders first, then the closest products by category, brand, audience and price.
create function public.recommend(p_product uuid,p_kind text default 'similar') returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(public.product_card(id) order by score desc),'[]') from (
    select p.id,case when p_kind='together' then (select count(*) from public.store_order_items a join public.store_order_items b on b.order_id=a.order_id and b.product_id=p.id where a.product_id=p_product)::numeric
      else (p.category_id is not distinct from t.category_id)::int*4+(p.brand_id=t.brand_id)::int+(p.audience=t.audience)::int+(lower(p.colour)=lower(t.colour))::int+(lower(p.material)=lower(t.material))::int+2-least(2,abs(ln((public.effective_price(p)+100)::numeric/(public.effective_price(t)+100)))) end score
    from public.products p,public.products t where t.id=p_product and p.id<>t.id and p.stock_quantity>0 and public.product_is_live(p.id) order by 2 desc nulls last limit 8) x where score>case when p_kind='together' then 0 else 3 end $$;
create function public.recommend_for(p_ids uuid[]) returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(public.product_card(id) order by score desc),'[]') from (
    select p.id,count(*)*3+max((p.brand_id=t.brand_id)::int)+ln(1+p.sold_count) score from public.products p join public.products t on t.id=any(p_ids[1:20]) and (p.category_id=t.category_id or p.brand_id=t.brand_id)
    where p.id<>all(p_ids) and p.stock_quantity>0 and public.product_is_live(p.id) group by p.id order by 2 desc limit 12) x $$;
create function public.track_view(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform set_config('kc.internal','on',true); update public.products set view_count=view_count+1 where id=p_id; perform set_config('kc.internal','',true); end $$;
create function public.sponsored(p_category text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare ids uuid[]; r jsonb;
begin
  select array_agg(id) into ids from (select a.id from public.ad_campaigns a join public.products p on p.id=a.product_id left join public.product_categories c on c.id=p.category_id left join public.product_categories pc on pc.id=c.parent_id
    where a.status='active' and a.starts_at<=now() and coalesce(a.ends_at,'infinity')>now() and p.stock_quantity>0 and public.product_is_live(p.id) and (p_category is null or p_category in(c.slug,pc.slug)) order by a.cost_per_click_paise*random() desc limit 2) x;
  if ids is null then return '[]'; end if;
  update public.ad_campaigns set impressions=impressions+1 where id=any(ids);
  select jsonb_agg(public.product_card(product_id)||jsonb_build_object('campaign_id',id)) into r from public.ad_campaigns where id=any(ids); return r;
end $$;

---------------------------------------------------------------- reporting
create function public.sales_report(p_from timestamptz,p_to timestamptz,p_seller uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not (public.has_perm('analytics') or (p_seller is not null and p_seller=public.my_seller_id())) then raise exception 'You do not have permission to see this report.' using errcode='42501'; end if;
  return (with i as (select x.*,o.created_at placed,o.user_id,o.phone from public.store_order_items x join public.store_orders o on o.id=x.order_id where o.created_at>=p_from and o.created_at<p_to and (p_seller is null or x.seller_id=p_seller) and o.payment_status in('paid','cod_due','partially_refunded','refunded')),
    good as (select * from i where status<>'cancelled')
  select jsonb_build_object('gmv_paise',(select coalesce(sum(unit_price_paise::bigint*quantity),0) from good),'net_paise',(select coalesce(sum(net_paise::bigint),0) from good where status not in('returned','refund_processing','refunded')),
    'commission_paise',(select coalesce(sum(unit_price_paise::bigint*quantity*commission_bps/10000),0) from good where status not in('returned','refund_processing','refunded')),
    'orders',(select count(distinct order_id) from good),'units',(select coalesce(sum(quantity),0) from good),'customers',(select count(distinct public.phone10(phone)) from good),
    'cancelled',(select count(*) from i where status='cancelled'),'returned',(select count(*) from good where status like 'return%' or status like 'refund%' or status='replaced'),'items',(select count(*) from i),
    'daily',(select coalesce(jsonb_agg(jsonb_build_object('day',d,'paise',v,'orders',n) order by d),'[]') from (select g::date d,coalesce(sum(good.unit_price_paise::bigint*good.quantity),0) v,count(distinct good.order_id) n from generate_series((p_from at time zone 'Asia/Kolkata')::date,((p_to-interval '1 second') at time zone 'Asia/Kolkata')::date,'1 day') g left join good on (good.placed at time zone 'Asia/Kolkata')::date=g::date group by 1) x),
    'products',(select coalesce(jsonb_agg(x order by x.paise desc),'[]') from (select product_id,name,sum(quantity) units,sum(unit_price_paise::bigint*quantity) paise from good group by 1,2 order by 4 desc limit 10) x),
    'categories',(select coalesce(jsonb_agg(x order by x.paise desc),'[]') from (select coalesce(pc.name,c.name,'Uncategorised') name,sum(good.unit_price_paise::bigint*good.quantity) paise from good left join public.products p on p.id=good.product_id left join public.product_categories c on c.id=p.category_id left join public.product_categories pc on pc.id=c.parent_id group by 1 order by 2 desc limit 10) x),
    'views',(select coalesce(sum(view_count),0) from public.products where p_seller is null or seller_id=p_seller)));
end $$;
create function public.admin_counts() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if coalesce(array_length(public.my_permissions(),1),0)=0 then raise exception 'Staff only.' using errcode='42501'; end if;
  return jsonb_build_object('sellers_pending',(select count(*) from public.sellers where status='pending'),'products_pending',(select count(*) from public.products where approval_status='pending'),'returns_open',(select count(*) from public.return_requests where status in('requested','approved','picked_up')),
    'refunds_open',(select count(*) from public.refunds where status in('pending','failed')),'tickets_open',(select count(*) from public.support_tickets where status='open'),'reviews_held',(select count(*) from public.product_reviews where status='held'),'to_ship',(select count(*) from public.store_order_items where status in('confirmed','processing','packed','ready_for_dispatch')),
    'ads_pending',(select count(*) from public.ad_campaigns where status='pending'),'customers',(select count(*) from auth.users),'sellers',(select count(*) from public.sellers where status='approved'),'low_stock',(select count(*) from public.products where is_active and stock_quantity<=low_stock_threshold));
end $$;
create function public.list_customers(p_q text default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform public.require_perm('customers');
  return (select coalesce(jsonb_agg(x),'[]') from (select u.id,u.email,u.phone,u.raw_user_meta_data->>'full_name' as name,u.created_at,u.last_sign_in_at,u.banned_until,(select count(*) from public.store_orders o where o.user_id=u.id) orders,(select coalesce(sum(total_paise),0) from public.store_orders o where o.user_id=u.id and o.payment_status in('paid','partially_refunded')) spent,(select role from public.staff_members s where s.user_id=u.id) staff_role
    from auth.users u where nullif(trim(p_q),'') is null or u.email ilike '%'||trim(p_q)||'%' or u.phone like '%'||regexp_replace(p_q,'\D','','g')||'%' and p_q ~ '\d{4}' or u.raw_user_meta_data->>'full_name' ilike '%'||trim(p_q)||'%' order by u.created_at desc limit 50) x);
end $$;
create function public.set_staff_role(p_email text,p_role text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid;
begin
  perform public.require_perm('*');
  select id into u from auth.users where lower(email)=lower(trim(p_email)); if u is null then raise exception 'No account uses this email. Ask them to sign up first.'; end if;
  if u=auth.uid() then raise exception 'You cannot change your own role.'; end if;
  if p_role is null then delete from public.staff_members where user_id=u; else insert into public.staff_members(user_id,role,added_by) values(u,p_role,auth.uid()) on conflict(user_id) do update set role=excluded.role; end if;
end $$;
create function public.list_staff() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin perform public.require_perm('*'); return (select coalesce(jsonb_agg(x),'[]') from (select s.user_id,u.email,s.role,s.created_at from public.staff_members s join auth.users u on u.id=s.user_id union all select a.user_id,u.email,'owner',a.created_at from public.store_admins a join auth.users u on u.id=a.user_id) x); end $$;
create function public.shared_wishlist(p_token uuid) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('name',w.name,'items',coalesce((select jsonb_agg(public.product_card(product_id)) from public.wishlist_items where wishlist_id=w.id and public.product_is_live(product_id)),'[]')) from public.wishlists w where w.share_token=p_token and w.is_shared $$;
-- Shared counter for rate limits, so limits hold across server instances.
create table public.rate_limits (key text primary key,count int not null,resets_at timestamptz not null);
create function public.hit_rate_limit(p_key text,p_max int,p_seconds int) returns boolean language plpgsql security definer set search_path='' as $$
declare n int;
begin
  insert into public.rate_limits values(p_key,1,now()+make_interval(secs=>p_seconds)) on conflict(key) do update set count=case when public.rate_limits.resets_at<now() then 1 else public.rate_limits.count+1 end,resets_at=case when public.rate_limits.resets_at<now() then excluded.resets_at else public.rate_limits.resets_at end returning count into n;
  if random()<0.01 then delete from public.rate_limits where resets_at<now()-interval '1 day'; end if;
  return n<=p_max;
end $$;

---------------------------------------------------------------- access
do $$ declare t text; begin
  foreach t in array array['addresses','cart_items','wishlists','wishlist_items','stock_alerts','product_reviews','review_votes','product_questions','support_tickets','ticket_messages','home_banners','home_sections','newsletter_subscribers','ad_campaigns','ad_clicks','search_synonyms','search_log','rate_limits'] loop execute format('alter table public.%I enable row level security',t); end loop;
  foreach t in array array['addresses','cart_items','wishlists','stock_alerts'] loop execute format('create policy "own" on public.%I for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()))',t); end loop;
  foreach t in array array['home_banners','home_sections','search_synonyms'] loop
    execute format('create policy "read" on public.%I for select using (true)',t); execute format('create policy "staff write" on public.%I for all to authenticated using ((select public.has_perm(''marketing''))) with check ((select public.has_perm(''marketing'')))',t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()',t||'_audit',t); end loop;
end $$;
create policy "own" on public.wishlist_items for all to authenticated using (wishlist_id in(select id from public.wishlists where user_id=(select auth.uid()))) with check (wishlist_id in(select id from public.wishlists where user_id=(select auth.uid())));
create policy "read" on public.product_reviews for select using (status='published' or user_id=(select auth.uid()) or (select public.has_perm('support')));
create policy "own" on public.review_votes for select to authenticated using (user_id=(select auth.uid()) or (select public.has_perm('support')));
create policy "read" on public.product_questions for select using ((not is_hidden and answer is not null) or user_id=(select auth.uid()) or (select public.has_perm('support')) or public.can_edit_product(product_id));
create policy "ask" on public.product_questions for insert to authenticated with check (user_id=(select auth.uid()) and answer is null and public.product_is_live(product_id));
create policy "staff" on public.product_questions for update to authenticated using ((select public.has_perm('support')));
create policy "own or staff" on public.support_tickets for select to authenticated using (user_id=(select auth.uid()) or (select public.has_perm('support')));
create policy "staff update" on public.support_tickets for update to authenticated using ((select public.has_perm('support')));
create policy "through ticket" on public.ticket_messages for select to authenticated using (ticket_id in(select id from public.support_tickets));
create policy "subscribe" on public.newsletter_subscribers for insert with check (unsubscribed_at is null);
create policy "staff read" on public.newsletter_subscribers for select to authenticated using ((select public.has_perm('marketing')));
create policy "seller or staff" on public.ad_campaigns for select to authenticated using (seller_id=(select public.my_seller_id()) or (select public.has_perm('marketing')));
create policy "staff read" on public.search_log for select to authenticated using ((select public.has_perm('analytics')) or (select public.has_perm('marketing')));
