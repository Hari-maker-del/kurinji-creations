-- Postgres lets everyone execute new functions by default. These lists are the public surface of the database;
-- tests/db/access.test.ts fails if a function is reachable without being listed here.
do $$
declare f record;
  public_api text[]:=array['has_perm','my_permissions','my_seller_id','house_seller_id','make_slug','phone10','effective_price','product_is_live','can_edit_product','owns_order','check_pincode','search_products','product_card','suggest_search','log_search','trending_searches','recommend','recommend_for','track_view','sponsored','shared_wishlist'];
  signed_in text[]:=array['require_perm','apply_as_seller','approve_product','review_seller','adjust_stock','adjust_store_inventory','adjust_store_loyalty_points','get_my_store_orders','can_manage_item','cancel_order_item','advance_order_item','create_shipment','update_shipment','request_return','update_return','settle_refund','seller_balance','record_payout','seller_orders',
    'submit_review','vote_review','moderate_review','reply_review','answer_question','open_ticket','reply_ticket','save_campaign','set_campaign_status','sales_report','admin_counts','list_customers','set_staff_role','list_staff'];
  server_only text[]:=array['audit','notify_user','price_cart','place_order','order_confirmed','move_stock','add_points','loyalty_tier','award_order_loyalty','reserve_store_loyalty_points','release_store_loyalty_redemption','confirm_paid_order_and_decrement_stock','release_unpaid_order','expire_unpaid_orders','item_refund','on_item_delivered','claim_refund','claim_promo_usage_for_order','release_promo_usage_for_order','increment_promo_usage','validate_store_referral_code','match_products','record_ad_click','hit_rate_limit',
    'audit_row','sync_variant_stock','product_before_write','log_stock_change','order_item_guard','order_item_rollup','product_alerts','refresh_ratings','set_updated_at'];
begin
  for f in select p.oid::regprocedure sig,p.proname n from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=any(public_api||signed_in||server_only) loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    execute format('grant execute on function %s to service_role',f.sig);
    if f.n=any(public_api) then execute format('grant execute on function %s to anon,authenticated',f.sig);
    elsif f.n=any(signed_in) then execute format('grant execute on function %s to authenticated',f.sig); end if;
  end loop;
end $$;
