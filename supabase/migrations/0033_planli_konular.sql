-- 0033: Öğrenci ekranı ve sıradaki ortak ödev aynı veritabanı görünümünden okunur.
begin;

create or replace function public.student_home_with_schedule(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_home jsonb := public.student_home(p_token);
  v_opens_at timestamptz;
  v_title text;
  v_topics text[];
begin
  if v_home->'assignment' <> 'null'::jsonb then return v_home; end if;

  -- student_home içindeki now() ile aynı zaman sınırını kullan.
  select a.opens_at, a.title into v_opens_at, v_title
  from public.assignments a
  join public.students s on s.class_id = a.class_id and s.grade = a.grade
  where s.id = (v_home->'me'->>'id')::uuid
    and a.opens_at > transaction_timestamp() and isfinite(a.opens_at)
  order by a.opens_at, a.created_at desc, a.id desc
  limit 1;

  if not found then return v_home || jsonb_build_object('next_opens_at', null); end if;

  -- Serbest başlıklarda yalnız saat döner. Haftalık başlıkta dersleri ve tarihleri çıkar.
  v_topics := regexp_match(v_title,
    '^[A-Za-zÇĞİÖŞÜçğıöşü]+(?: [A-Za-zÇĞİÖŞÜçğıöşü]+)* ve [A-Za-zÇĞİÖŞÜçğıöşü]+(?: [A-Za-zÇĞİÖŞÜçğıöşü]+)* [0-9]{2}\.[0-9]{2}\.[0-9]{2}–[0-9]{2}\.[0-9]{2}\.[0-9]{2} ([^\s/](?:[^/\r\n]*[^\s/])?) / ([^\s/](?:[^/\r\n]*[^\s/])?)$');

  v_home := v_home || jsonb_build_object('next_opens_at', v_opens_at);
  if v_topics is not null then v_home := v_home || jsonb_build_object('next_topics', v_topics); end if;
  return v_home;
end;
$$;

revoke all on function public.student_home_with_schedule(text) from public, anon, authenticated;
grant execute on function public.student_home_with_schedule(text) to anon;

commit;
