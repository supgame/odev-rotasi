#!/usr/bin/env bash
# 0034 için ağsız, geçici PostgreSQL. Yalnız yerel imaj ve örnek veriler kullanılır.
set -eu -o pipefail
cd "$(dirname "$0")/.."
ct="rota-oturum-test-$$"
podman run --rm --detach --pull=never --network none --name "$ct" -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/library/postgres:15-alpine >/dev/null
trap 'podman stop --time 1 "$ct" >/dev/null' EXIT
for i in $(seq 1 40); do podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q && break; sleep .5; done
{
cat <<'SQL'
create role anon;
create role authenticated;
create role disarida;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
SQL
cat supabase/migrations/{0001_init,0031_sinif_mesajlari,0034_ogrenci_oturum_kapat,0034_ogrenci_oturum_kapat}.sql
cat <<'SQL'
do $$
declare f regprocedure := 'public.student_logout(text)';
begin
  assert has_function_privilege('anon', f, 'execute');
  assert not has_function_privilege('authenticated', f, 'execute');
  assert not has_function_privilege('disarida', f, 'execute');
  assert not has_table_privilege('anon', 'public.student_sessions', 'select,insert,update,delete');
  assert not has_table_privilege('authenticated', 'public.student_sessions', 'select,insert,update,delete');
  assert (select prosecdef and proconfig = array['search_path=pg_catalog'] from pg_proc where oid = f);
end $$;

insert into auth.users values ('10000000-0000-0000-0000-000000000001');
insert into public.classes (name, code, teacher_id) values ('Test', 'TEST', '10000000-0000-0000-0000-000000000001');
insert into public.students (id, class_id, display_name, animal, grade)
select v.id::uuid, c.id, v.name, 'cat', 3
from public.classes c, (values ('20000000-0000-0000-0000-000000000001','A'), ('20000000-0000-0000-0000-000000000002','B')) v(id, name);

set role anon;
do $$
declare
  a uuid := '20000000-0000-0000-0000-000000000001';
  b uuid := '20000000-0000-0000-0000-000000000002';
  kapatilan text := public.student_login('TEST', a, '1234')->>'token';
  diger_aygit text := public.student_login('TEST', a, '1234')->>'token';
  diger_ogrenci text := public.student_login('TEST', b, '5678')->>'token';
  gelen jsonb;
begin
  perform public.student_send_message(diger_ogrenci, a, gen_random_uuid(), 'merhaba', null);
  gelen := public.student_messages(kapatilan, b);
  assert jsonb_array_length(gelen) = 1;

  perform public.student_logout(null);
  perform public.student_logout('');
  perform public.student_logout('bilinmeyen');
  assert public.student_messages(kapatilan, b) = gelen;
  perform public.student_logout(kapatilan);
  perform public.student_logout(kapatilan);

  begin
    perform public.student_home(kapatilan);
    raise exception 'eski oturum ana sayfayı açtı';
  exception when raise_exception then
    if sqlerrm <> 'OTURUM_YOK' then raise; end if;
  end;
  begin
    perform public.student_messages(kapatilan, b);
    raise exception 'eski oturum mesajları okudu';
  exception when raise_exception then
    if sqlerrm <> 'OTURUM_YOK' then raise; end if;
  end;
  begin
    perform public.student_read_messages(kapatilan, b, array[(gelen->0->>'id')::uuid]);
    raise exception 'eski oturum mesajı okundu yaptı';
  exception when raise_exception then
    if sqlerrm <> 'OTURUM_YOK' then raise; end if;
  end;

  assert public.student_messages(diger_aygit, b) = gelen, 'aynı öğrencinin diğer oturumu korunur';
  assert jsonb_array_length(public.student_messages(diger_ogrenci, a)) = 1, 'başka öğrencinin oturumu korunur';
  assert public.student_login('TEST', a, '1234')->>'token' <> kapatilan, 'aynı PIN ile yeniden girilir';
end $$;
SQL
} | podman exec -i "$ct" psql -h 127.0.0.1 -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres
echo 'Öğrenci oturum iptali ve mesaj erişimi geçti'
