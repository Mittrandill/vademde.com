-- Çalışma alanı ana (raporlama) para birimi.
--
-- workspaces.default_value_unit_code zaten var (varsayılan 'TRY', canlıda tüm satırlar 'TRY').
-- Bu migration onu ana para birimi olarak kullanılabilir hale getirir:
--   1. Değer yalnızca ana birim olabilecek fiat kodlarla sınırlanır (TRY, USD, EUR).
--   2. setup_initial_workspaces isteğe bağlı p_base_currency alır; yeni alan(lar) ve ilk "Kasa"
--      hesabı bu birimle açılır. Parametre verilmezse 'TRY' — eski uygulama sürümleri 3 parametreyle
--      çağırmaya devam eder ve davranış birebir aynıdır.
--
-- Mevcut veriye dokunulmaz: hiçbir satır güncellenmez.

alter table public.workspaces
  add constraint workspaces_default_value_unit_code_check
  check (default_value_unit_code in ('TRY', 'USD', 'EUR'));

drop function if exists public.setup_initial_workspaces(text, text, bigint);

create or replace function public.setup_initial_workspaces(
  p_mode text,
  p_name text default null,
  p_opening_balance_minor bigint default null,
  p_base_currency text default null
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_primary uuid;
  v_locale text;
  v_limit integer;
  v_count integer;
  v_base text := coalesce(nullif(btrim(p_base_currency), ''), 'TRY');
begin
  if v_uid is null then
    raise exception 'Oturum bulunamadı';
  end if;

  if v_base not in ('TRY', 'USD', 'EUR') then
    raise exception 'Geçersiz ana para birimi: %', v_base using errcode = 'check_violation';
  end if;

  select coalesce(p.locale, 'tr') into v_locale from public.profiles p where p.id = v_uid;

  v_limit := public.workspace_limit_for_owner(v_uid);
  v_count := public.owned_workspace_count(v_uid);

  if p_mode = 'both' then
    if v_count + 2 > v_limit then
      raise exception 'WORKSPACE_LIMIT_REACHED: Ücretsiz planda % çalışma alanı oluşturabilirsiniz. Hem kişisel hem işletme alanı için planınızı yükseltin.', v_limit
        using errcode = 'check_violation';
    end if;
    insert into public.workspaces (owner_id, name, type, default_value_unit_code)
      values (v_uid, case when v_locale = 'en' then 'Personal' else 'Kişisel' end, 'personal', v_base)
      returning id into v_primary;
    insert into public.workspaces (owner_id, name, type, default_value_unit_code)
      values (v_uid, case when v_locale = 'en' then 'Business' else 'İşletme' end, 'business', v_base);
    if p_opening_balance_minor is not null then
      insert into public.accounts (workspace_id, name, type, opening_balance_minor, currency_code)
        values (v_primary, case when v_locale = 'en' then 'Cash' else 'Kasa' end, 'cash', p_opening_balance_minor, v_base);
    end if;
  elsif p_mode in ('personal', 'business') then
    insert into public.workspaces (owner_id, name, type, default_value_unit_code)
      values (v_uid, coalesce(nullif(btrim(p_name), ''), case when v_locale = 'en' then 'Workspace' else 'Çalışma Alanı' end), p_mode, v_base)
      returning id into v_primary;
    if p_opening_balance_minor is not null then
      insert into public.accounts (workspace_id, name, type, opening_balance_minor, currency_code)
        values (v_primary, case when v_locale = 'en' then 'Cash' else 'Kasa' end, 'cash', p_opening_balance_minor, v_base);
    end if;
  else
    raise exception 'Geçersiz çalışma alanı türü: %', p_mode;
  end if;

  return v_primary;
end;
$function$;

revoke all on function public.setup_initial_workspaces(text, text, bigint, text) from public, anon;
grant execute on function public.setup_initial_workspaces(text, text, bigint, text) to authenticated, service_role;
