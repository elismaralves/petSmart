-- PetSmart V1. Aplique no SQL Editor de um projeto Supabase novo.
begin;
create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create table if not exists public.admin_profiles(user_id uuid primary key references auth.users(id) on delete cascade, full_name text not null, role text not null default 'staff' check(role in ('admin','staff')), created_at timestamptz not null default now());
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public,auth as $$ select exists(select 1 from public.admin_profiles where user_id=auth.uid() and role in ('admin','staff')); $$;

create table if not exists public.categories(id uuid primary key default gen_random_uuid(),name text not null unique,description text,category_type text not null check(category_type in ('produto','servico','ambos')),is_active boolean not null default true,sort_order int not null default 0,created_at timestamptz not null default now());
create table if not exists public.products(id uuid primary key default gen_random_uuid(),category_id uuid references public.categories(id) on delete set null,name text not null,slug text not null unique,description text,price numeric(10,2) check(price is null or price>=0),image_url text,is_active boolean not null default false,is_featured boolean not null default false,stock_quantity int check(stock_quantity is null or stock_quantity>=0),created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table if not exists public.services(id uuid primary key default gen_random_uuid(),category_id uuid references public.categories(id) on delete set null,name text not null,slug text not null unique,description text,price numeric(10,2) not null check(price>=0),duration_minutes int not null check(duration_minutes between 5 and 480),image_url text,is_active boolean not null default false,is_featured boolean not null default false,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table if not exists public.customers(id uuid primary key default gen_random_uuid(),full_name text not null,email text not null,phone text not null,postal_code text,street text,street_number text,address_complement text,neighborhood text,city text,state text,accepts_marketing boolean not null default false,created_at timestamptz not null default now());
create table if not exists public.pets(id uuid primary key default gen_random_uuid(),customer_id uuid not null references public.customers(id) on delete cascade,name text not null,species text not null,size text not null default 'nao_informado' check(size in ('pequeno','medio','grande','nao_informado')),breed text,notes text,created_at timestamptz not null default now());
create table if not exists public.business_hours(id uuid primary key default gen_random_uuid(),weekday smallint not null check(weekday between 0 and 6),opens_at time not null,closes_at time not null,is_closed boolean not null default false,check(closes_at>opens_at),unique(weekday,opens_at));
create table if not exists public.blocked_periods(id uuid primary key default gen_random_uuid(),starts_at timestamptz not null,ends_at timestamptz not null,reason text,created_at timestamptz not null default now(),check(ends_at>starts_at));
create table if not exists public.appointments(id uuid primary key default gen_random_uuid(),customer_id uuid not null references public.customers(id) on delete restrict,pet_id uuid references public.pets(id) on delete set null,starts_at timestamptz not null,ends_at timestamptz not null,status text not null default 'agendado' check(status in ('agendado','em_andamento','concluido','cancelado')),customer_notes text,internal_notes text,cancellation_reason text,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),check(ends_at>starts_at));
-- Impede que duas requisições concorrentes confirmem horários sobrepostos.
do $$ begin if not exists(select 1 from pg_constraint where conname='appointments_no_overlap') then alter table public.appointments add constraint appointments_no_overlap exclude using gist(tstzrange(starts_at,ends_at,'[)') with &&) where(status in ('agendado','em_andamento')); end if; end $$;
create table if not exists public.appointment_services(id uuid primary key default gen_random_uuid(),appointment_id uuid not null references public.appointments(id) on delete cascade,service_id uuid not null references public.services(id) on delete restrict,price_at_booking numeric(10,2) not null check(price_at_booking>=0),duration_minutes int not null check(duration_minutes>0),unique(appointment_id,service_id));
create table if not exists public.chatbot_faq(id uuid primary key default gen_random_uuid(),question text not null,answer text not null,keywords text[] not null default '{}',related_product_id uuid references public.products(id) on delete set null,related_service_id uuid references public.services(id) on delete set null,is_active boolean not null default true,sort_order int not null default 0,check(related_product_id is null or related_service_id is null));
create table if not exists public.coupons(id uuid primary key default gen_random_uuid(),code text not null unique default('PET-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))),description text,discount_percent numeric(5,2) not null check(discount_percent>0 and discount_percent<=100),starts_at timestamptz,expires_at timestamptz,max_uses int check(max_uses is null or max_uses>0),uses_count int not null default 0 check(uses_count>=0),is_active boolean not null default false,check(expires_at is null or starts_at is null or expires_at>starts_at));
create table if not exists public.coupon_products(coupon_id uuid not null references public.coupons(id) on delete cascade,product_id uuid not null references public.products(id) on delete cascade,primary key(coupon_id,product_id));
create table if not exists public.coupon_services(coupon_id uuid not null references public.coupons(id) on delete cascade,service_id uuid not null references public.services(id) on delete cascade,primary key(coupon_id,service_id));
create table if not exists public.campaigns(id uuid primary key default gen_random_uuid(),title text not null,description text,coupon_id uuid references public.coupons(id) on delete set null,starts_at timestamptz,ends_at timestamptz,is_published boolean not null default false,created_at timestamptz not null default now(),check(ends_at is null or starts_at is null or ends_at>starts_at));
create table if not exists public.store_settings(id uuid primary key default gen_random_uuid(),store_name text not null default 'PetSmart',description text,phone text,whatsapp text,email text,address text,booking_instructions text,instagram_url text,facebook_url text,logo_url text,updated_at timestamptz not null default now());
alter table public.store_settings add column if not exists booking_instructions text;
create index if not exists idx_appointments_starts on public.appointments(starts_at);
create index if not exists idx_products_category on public.products(category_id);
create index if not exists idx_services_category on public.services(category_id);

create or replace function public.available_slots(p_date date,p_service_ids uuid[] default null)
returns table(slot text) language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v_day int; v_min int; h record; t time; v_start timestamptz; v_end timestamptz;
begin
 if p_date < (now() at time zone 'America/Sao_Paulo')::date then return; end if;
 v_day:=extract(dow from p_date)::int;
 select coalesce(sum(duration_minutes),30) into v_min from public.services where id=any(coalesce(p_service_ids,'{}'::uuid[])) and is_active;
 if p_service_ids is not null and (select count(*) from public.services where id=any(p_service_ids) and is_active)<>cardinality(p_service_ids) then return; end if;
 for h in select opens_at,closes_at from public.business_hours where weekday=v_day and not is_closed loop
  t:=h.opens_at;
  while t+make_interval(mins=>v_min)<=h.closes_at loop
   v_start:=(p_date+t) at time zone 'America/Sao_Paulo'; v_end:=v_start+make_interval(mins=>v_min);
   if v_start>now()
    and not exists(select 1 from public.appointments a where a.status in ('agendado','em_andamento') and tstzrange(a.starts_at,a.ends_at,'[)') && tstzrange(v_start,v_end,'[)'))
    and not exists(select 1 from public.blocked_periods b where tstzrange(b.starts_at,b.ends_at,'[)') && tstzrange(v_start,v_end,'[)')) then slot:=to_char(t,'HH24:MI');return next; end if;
   t:=t+interval '30 minutes';
  end loop;
 end loop;
end $$;

create or replace function public.request_appointment(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_customer uuid;v_pet uuid;v_appointment uuid;v_start timestamptz;v_end timestamptz;v_duration int;v_ids uuid[];v_service_count int;v_customer_json jsonb;v_pet_json jsonb;
begin
 v_customer_json:=p_payload->'customer';v_pet_json:=p_payload->'pet';
 if jsonb_typeof(v_customer_json)<>'object' or jsonb_typeof(v_pet_json)<>'object' then raise exception 'invalid payload'; end if;
 v_start:=(p_payload->>'starts_at')::timestamptz;
 if v_start<=now() or v_start>(now()+interval '120 days') then raise exception 'invalid date'; end if;
 select array_agg(distinct value::uuid) into v_ids from jsonb_array_elements_text(p_payload->'service_ids') as input(value);
 if coalesce(cardinality(v_ids),0)<1 or cardinality(v_ids)>4 then raise exception 'invalid services'; end if;
 select coalesce(sum(duration_minutes),0),count(*) into v_duration,v_service_count from public.services where id=any(v_ids) and is_active;
 if v_service_count<>cardinality(v_ids) then raise exception 'invalid services'; end if;
 if not exists(select 1 from public.business_hours h where h.weekday=extract(dow from (v_start at time zone 'America/Sao_Paulo'))::int and not h.is_closed and (v_start at time zone 'America/Sao_Paulo')::time>=h.opens_at and ((v_start at time zone 'America/Sao_Paulo')::time+make_interval(mins=>v_duration))<=h.closes_at and mod(extract(epoch from ((v_start at time zone 'America/Sao_Paulo')::time-h.opens_at))::int,1800)=0 and extract(second from (v_start at time zone 'America/Sao_Paulo'))=0) then raise exception 'P0001: slot unavailable'; end if;
 v_end:=v_start+make_interval(mins=>v_duration);
 if exists(select 1 from public.blocked_periods b where tstzrange(b.starts_at,b.ends_at,'[)') && tstzrange(v_start,v_end,'[)')) then raise exception 'P0001: slot unavailable'; end if;
 insert into public.customers(full_name,email,phone,postal_code,street,street_number,address_complement,neighborhood,city,state,accepts_marketing)
 values(trim(v_customer_json->>'full_name'),lower(trim(v_customer_json->>'email')),trim(v_customer_json->>'phone'),nullif(trim(v_customer_json->>'postal_code'),''),nullif(trim(v_customer_json->>'street'),''),nullif(trim(v_customer_json->>'street_number'),''),nullif(trim(v_customer_json->>'address_complement'),''),nullif(trim(v_customer_json->>'neighborhood'),''),nullif(trim(v_customer_json->>'city'),''),nullif(trim(v_customer_json->>'state'),''),coalesce((v_customer_json->>'accepts_marketing')::boolean,false)) returning id into v_customer;
 insert into public.pets(customer_id,name,species,size,breed,notes) values(v_customer,trim(v_pet_json->>'name'),trim(v_pet_json->>'species'),coalesce(v_pet_json->>'size','nao_informado'),nullif(trim(v_pet_json->>'breed'),''),nullif(trim(v_pet_json->>'notes'),'')) returning id into v_pet;
 insert into public.appointments(customer_id,pet_id,starts_at,ends_at,customer_notes) values(v_customer,v_pet,v_start,v_end,left(p_payload->>'customer_notes',1000)) returning id into v_appointment;
 insert into public.appointment_services(appointment_id,service_id,price_at_booking,duration_minutes) select v_appointment,s.id,s.price,s.duration_minutes from public.services s where s.id=any(v_ids);
 return jsonb_build_object('id',v_appointment,'starts_at',v_start,'status','agendado');
exception when exclusion_violation then raise exception using errcode='P0001',message='slot unavailable';
end $$;

create or replace function public.admin_dashboard() returns jsonb language sql stable security definer set search_path=public,auth as $$
 select jsonb_build_object('today',(select count(*) from appointments where (starts_at at time zone 'America/Sao_Paulo')::date=(now() at time zone 'America/Sao_Paulo')::date and status<>'cancelado'),'upcoming',(select count(*) from appointments where starts_at>now() and status in ('agendado','em_andamento')),'cancelled',(select count(*) from appointments where status='cancelado'),'top_services',(select coalesce(jsonb_agg(jsonb_build_object('name',name,'total',total)),'[]'::jsonb) from (select s.name,count(*) total from appointment_services x join services s on s.id=x.service_id join appointments a on a.id=x.appointment_id where a.created_at>now()-interval '30 days' and a.status<>'cancelado' group by s.name order by total desc limit 5) q));
$$;

-- Leitura pública limitada ao catálogo e a configurações já publicáveis.
do $$ declare t text; begin foreach t in array array['admin_profiles','categories','products','services','customers','pets','business_hours','blocked_periods','appointments','appointment_services','chatbot_faq','coupons','coupon_products','coupon_services','campaigns','store_settings'] loop execute format('alter table public.%I enable row level security',t); end loop; end $$;
-- Políticas estáveis para reexecução da migração.
do $$ declare t text; p record; begin foreach t in array array['admin_profiles','categories','products','services','customers','pets','business_hours','blocked_periods','appointments','appointment_services','chatbot_faq','coupons','coupon_products','coupon_services','campaigns','store_settings'] loop for p in select policyname from pg_policies where schemaname='public' and tablename=t loop execute format('drop policy %I on public.%I',p.policyname,t); end loop; end loop; end $$;
create policy admin_profiles_admin on public.admin_profiles for all to authenticated using(is_admin()) with check(is_admin());
create policy categories_public on public.categories for select to anon,authenticated using(is_active);
create policy categories_admin on public.categories for all to authenticated using(is_admin()) with check(is_admin());
create policy products_public on public.products for select to anon,authenticated using(is_active);
create policy products_admin on public.products for all to authenticated using(is_admin()) with check(is_admin());
create policy services_public on public.services for select to anon,authenticated using(is_active);
create policy services_admin on public.services for all to authenticated using(is_admin()) with check(is_admin());
create policy hours_public on public.business_hours for select to anon,authenticated using(true);
create policy hours_admin on public.business_hours for all to authenticated using(is_admin()) with check(is_admin());
create policy admins_only_customers on public.customers for all to authenticated using(is_admin()) with check(is_admin());
create policy admins_only_pets on public.pets for all to authenticated using(is_admin()) with check(is_admin());
create policy admins_only_appointments on public.appointments for all to authenticated using(is_admin()) with check(is_admin());
create policy admins_only_appointment_services on public.appointment_services for all to authenticated using(is_admin()) with check(is_admin());
create policy admins_only_blocked on public.blocked_periods for all to authenticated using(is_admin()) with check(is_admin());
create policy faq_public on public.chatbot_faq for select to anon,authenticated using(is_active);
create policy faq_admin on public.chatbot_faq for all to authenticated using(is_admin()) with check(is_admin());
create policy campaigns_public on public.campaigns for select to anon,authenticated using(is_published);
create policy campaigns_admin on public.campaigns for all to authenticated using(is_admin()) with check(is_admin());
create policy settings_public on public.store_settings for select to anon,authenticated using(true);
create policy settings_admin on public.store_settings for all to authenticated using(is_admin()) with check(is_admin());
create policy coupons_admin on public.coupons for all to authenticated using(is_admin()) with check(is_admin());
create policy coupon_products_admin on public.coupon_products for all to authenticated using(is_admin()) with check(is_admin());
create policy coupon_services_admin on public.coupon_services for all to authenticated using(is_admin()) with check(is_admin());
revoke all on function public.request_appointment(jsonb) from public,anon,authenticated;
grant execute on function public.request_appointment(jsonb) to service_role;
revoke all on function public.available_slots(date,uuid[]) from public;
grant execute on function public.available_slots(date,uuid[]) to anon,authenticated;
revoke all on function public.admin_dashboard() from public,anon,authenticated;
grant execute on function public.admin_dashboard() to service_role;
commit;
