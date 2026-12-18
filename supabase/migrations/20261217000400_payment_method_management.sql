begin;

alter table public.payment_methods
  add column display_order integer not null default 100,
  add column additional_info text not null default '';

alter table public.payment_methods
  add constraint payment_methods_display_order_check check(display_order between 0 and 1000),
  add constraint payment_methods_additional_info_check check(char_length(additional_info)<=500);

update public.payment_methods set display_order=case method when 'CBE' then 10 when 'Telebirr' then 20 else 100 end;

create or replace function public.payment_methods_for_students()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('method',method,'account_holder',account_holder,
    'account_identifier',account_identifier,'instructions',instructions,'additional_info',additional_info,
    'display_order',display_order) order by display_order,method),'[]'::jsonb)
  from public.payment_methods where active;
$$;
revoke all on function public.payment_methods_for_students() from public,anon,authenticated,service_role;
grant execute on function public.payment_methods_for_students() to anon,authenticated;

create or replace function public.admin_payment_methods()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('method',method,'account_holder',account_holder,
    'account_identifier',account_identifier,'instructions',instructions,'additional_info',additional_info,
    'active',active,'display_order',display_order,'updated_at',updated_at,'updated_by',updated_by)
    order by display_order,method),'[]'::jsonb) into result from public.payment_methods;
  return result;
end;
$$;
revoke all on function public.admin_payment_methods() from public,anon,authenticated,service_role;
grant execute on function public.admin_payment_methods() to authenticated;

create or replace function public.admin_save_payment_method_details(
 p_method text,p_account_holder text,p_account_identifier text,p_instructions text,p_additional_info text,p_active boolean,p_display_order integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid; old_row public.payment_methods%rowtype;
begin
 actor:=(select auth.uid());
 if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
  raise exception using errcode='42501',message='Admin access required'; end if;
 if p_method not in ('CBE','Telebirr') or p_account_holder is null or char_length(pg_catalog.btrim(p_account_holder)) not between 2 and 120
  or p_account_identifier is null or char_length(pg_catalog.btrim(p_account_identifier)) not between 3 and 120
  or p_instructions is null or char_length(pg_catalog.btrim(p_instructions)) not between 3 and 1000
  or p_additional_info is null or char_length(p_additional_info)>500 or p_active is null or p_display_order not between 0 and 1000 then
  raise exception using errcode='22023',message='Payment method configuration is invalid'; end if;
 select * into old_row from public.payment_methods where method=p_method for update;
 if not found then raise exception using errcode='P0002',message='Payment method not found'; end if;
 update public.payment_methods set account_holder=pg_catalog.btrim(p_account_holder),account_identifier=pg_catalog.btrim(p_account_identifier),
  instructions=pg_catalog.btrim(p_instructions),additional_info=pg_catalog.btrim(p_additional_info),active=p_active,display_order=p_display_order,updated_by=actor
  where method=p_method;
 insert into public.admin_audit_logs(actor_id,action,target_type,target_id,before_context,after_context) values(actor,'payment_method.updated','payment_method',p_method,
  jsonb_build_object('account_holder',old_row.account_holder,'account_identifier',old_row.account_identifier,'instructions',old_row.instructions,
   'additional_info',old_row.additional_info,'active',old_row.active,'display_order',old_row.display_order),
  jsonb_build_object('account_holder',pg_catalog.btrim(p_account_holder),'account_identifier',pg_catalog.btrim(p_account_identifier),
   'instructions',pg_catalog.btrim(p_instructions),'additional_info',pg_catalog.btrim(p_additional_info),'active',p_active,'display_order',p_display_order));
 return jsonb_build_object('method',p_method,'active',p_active,'display_order',p_display_order);
end $$;
revoke all on function public.admin_save_payment_method_details(text,text,text,text,text,boolean,integer) from public,anon,authenticated,service_role;
grant execute on function public.admin_save_payment_method_details(text,text,text,text,text,boolean,integer) to authenticated;

commit;
