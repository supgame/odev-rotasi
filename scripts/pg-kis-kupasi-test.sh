#!/usr/bin/env bash
# Yalnız yeni bir yerel küme. --sync önce week.json ile 0057 ve 0058 kopyalarını yeniler.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ ! -f .check/pg19-env ]] || source .check/pg19-env
unset PGDATABASE PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
mig=supabase/migrations/0057_kis_kupasi.sql
cup=supabase/migrations/0058_guncel_kupa.sql
full=supabase/KURULUM_TEK_SEFER.sql
tmp=$(mktemp -d /tmp/rota-kis.XXXXXX)
cleanup() {
  if [[ -f $tmp/data/postmaster.pid ]]; then pg_ctl -D "$tmp/data" -m immediate -w stop >/dev/null; fi
  rm -rf -- "$tmp"
}
trap cleanup EXIT
python3 - "$mig" "$full" "$tmp" "$@" <<'PY'
import hashlib, json, pathlib, re, sys
mig, full, tmp = map(pathlib.Path, sys.argv[1:4])
sync = sys.argv[4:] == ['--sync']
if sys.argv[4:] and not sync:
    raise SystemExit('Kullanım: scripts/pg-kis-kupasi-test.sh [--sync]')
week = json.loads(pathlib.Path('src/winter/week.json').read_text())
sql = original = mig.read_text()
setup = full.read_text()
current = pathlib.Path('supabase/migrations/0058_guncel_kupa.sql')
next_sql = next_original = current.read_text()
for part in (original,next_original):
    assert setup.count(part)==1, f'Kurulumda tek eş kopya olmalı: {part.splitlines()[0]}'
def encode(x):
    return json.dumps(x, ensure_ascii=False, allow_nan=False)
def literal(x):
    return "'" + encode(x).replace("'", "''") + "'::jsonb"
rows = []
for g, n in [(3,40), (4,50)]:
    w = week[str(g)]
    cup = w['cup']
    assert len(cup) == 6 and w['grade'] == g and len(w['questions']) == n
    sizes = [len(r['options']) for r in cup]
    keys = [r['answer'] for r in cup]
    assert all(type(k) is int and 0 <= k < s and s >= 2 for k,s in zip(keys,sizes))
    data = [[f'q{i}', 'mc', q['panelText'], q['panelOptions']] for i,q in enumerate(w['questions'],1)]
    signature = hashlib.sha256(encode(data).encode()).hexdigest()
    sql, count = re.subn(rf"(when a.grade = {g} and a.id = [^\n]+\n +then ')[a-f0-9]{{64}}'", rf"\g<1>{signature}'", sql)
    assert count == 1
    sql, count = re.subn(rf"(v_set.grade = {g} then\s+v_sizes := array)\[[\d,]+\];(\s+v_key := array)\[[\d,]+\];",
        rf"\g<1>{str(sizes).replace(' ','')};\g<2>{str(keys).replace(' ','')};", sql)
    assert count == 1
    aid = f'0de60031-2026-4dec-a00{g}-{n:012d}'
    next_sql, count = re.subn(rf"('{aid}',{g},'Bilgi Kupası',)'[a-f0-9]{{64}}',array\[[\d,]+\],array\[[\d,]+\]",
        rf"\g<1>'{signature}',array{str(sizes).replace(' ','')},array{str(keys).replace(' ','')}", next_sql)
    assert count==1
    # Ödev anahtarı gizli kalır. Testte her sorunun ilk seçeneği doğru sayılır.
    qs = [dict(id=i, type=t, text=x, options=o, answer=0) for i,t,x,o in data]
    rows.append(f"({g},'0de60031-2026-4dec-a00{g}-{n:012d}',{literal(qs)},{literal(cup)})")
if sql != original or next_sql != next_original:
    if not sync: raise SystemExit('Paket değişti. scripts/pg-kis-kupasi-test.sh --sync ile yenileyin.')
    mig.write_text(sql)
    current.write_text(next_sql)
    full.write_text(setup.replace(original,sql).replace(next_original,next_sql))
    print('0057 ve 0058 kopyalarında soru imzaları ve kupa anahtarları yenilendi.')
(tmp/'week.sql').write_text('create schema t; create table t.bank(g integer, aid uuid, q jsonb, cup jsonb);\n'
    + 'insert into t.bank values ' + ',\n'.join(rows) + ';\n')
PY
cmp <(sed -n '/^-- 0057:/,/^commit;$/p' "$full") "$mig"
export PGHOST=$tmp PGUSER=postgres PGPORT=5432
initdb -D "$tmp/data" -U postgres -A trust --locale=C -E UTF8 > "$tmp/init.log"
pg_ctl -D "$tmp/data" -l "$tmp/pg.log" -o "-h '' -k $tmp -c fsync=off" -w start >/dev/null
sql() { psql -h "$tmp" -U postgres -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
db=postgres
sql <<'SQL'
create role anon;
create role authenticated;
create role disarida;
create database yukselt;
create database kurulum;
SQL
for db in yukselt kurulum; do
  sql <<'SQL'
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
SQL
  if [[ $db == yukselt ]]; then
    for m in supabase/migrations/*.sql; do
      [[ ${m##*/} < 0057_ ]] || continue
      cat "$m"; printf '\n'
    done | sql > "$tmp/install.log"
    sql -f "$mig"
  else
    sql -f "$full" > "$tmp/install.log"
  fi
  sql -f "$tmp/week.sql"
  sql <<'SQL'
set plpgsql.check_asserts=on;
do $$ declare
  f regprocedure := 'public.save_winter_round(text,uuid,jsonb)';
  r regrole;
begin
  assert (select prosecdef and proconfig=array['search_path=pg_catalog'] from pg_proc where oid=f);
  assert (select relrowsecurity from pg_class where oid='odev_private.winter_scores'::regclass);
  foreach r in array array['anon','authenticated','disarida']::regrole[] loop
    assert has_function_privilege(r,f,'execute') = (r='anon'::regrole);
    assert not has_function_privilege(r,'odev_private.winter_complete(public.submissions,jsonb)','execute');
    assert not has_function_privilege(r,'odev_private.winter_entry()','execute');
    assert not has_function_privilege(r,'odev_private.winter_package(public.assignments)','execute');
    assert not has_table_privilege(r,'odev_private.winter_scores','select,insert,update,delete,truncate,references,trigger');
  end loop;
end $$;
insert into auth.users values ('00000000-0000-0000-0000-000000000002');
insert into public.classes(name,code,teacher_id)
  select n,n,('00000000-0000-0000-0000-00000000000'||i)::uuid from unnest(array['A','B']) with ordinality x(n,i);
insert into public.students(class_id,display_name,animal,grade,equipped,gender)
  select c.id,n,'cat',g,'{"hat":"unlisted","hidden":"secret","pet":"pet_capybara"}','kiz'
  from (values ('A','M',3),('A','N',3),('A','P',3),('A','D',3),('A','X',3),('A','Y',3),
               ('A','Z',3),('A','U',3),('A','F',4),('A','K',4),('B','B',3)) f(k,n,g)
  join public.classes c on c.code=k;
insert into public.student_sessions(token,student_id) select 't-'||display_name,id from public.students;
insert into public.student_sessions(token,student_id,created_at,expires_at)
  select 't-old',id,now()-interval '2 days',now()-interval '1 day' from public.students where display_name='M';
insert into public.assignments(id,class_id,grade,title,opens_at,closes_at,questions)
  select aid,c.id,g,'Kış',now()-interval '1 day',now()+interval '1 day',q
  from t.bank,public.classes c where c.code='A';
insert into public.assignments(id,class_id,grade,title,opens_at,closes_at,questions)
  select '00000000-0000-0000-0000-000000000003',class_id,3,'Kopya',opens_at,closes_at,questions
  from public.assignments where grade=3;
create function t.a(given int) returns uuid language sql stable as $$select aid from t.bank where g=given$$;
create function t.sub(n text) returns uuid language sql stable as $$
  select s.id from public.submissions s join public.students p on p.id=s.student_id where p.display_name=n
$$;
create function t.answers(gr int) returns jsonb language sql stable as $$
  select jsonb_object_agg(i->>'id',0) from t.bank, jsonb_array_elements(q) i where g=gr
$$;
create function t.picks(gr int,n int) returns jsonb language sql stable as $$
  select jsonb_agg(case when pos<=n then (i->>'answer')::int
    else ((i->>'answer')::int+1)%jsonb_array_length(i->'options') end order by pos)
  from t.bank,jsonb_array_elements(cup) with ordinality r(i,pos) where g=gr
$$;
create function t.err(n text,aid uuid,p jsonb) returns text language plpgsql as $$
begin
  perform public.save_winter_round('t-'||n,aid,p);
  return 'BAŞARI';
exception when raise_exception then return sqlerrm;
end $$;
grant usage on schema t to anon;
grant select on t.bank to anon;
set role anon;
do $$ declare r record; begin
  for r in select * from (values ('M',3),('N',3),('P',3),('D',3),('X',3),('Y',3),('F',4),('K',4)) a(n,g) loop
    perform public.submit_assignment('t-'||r.n,t.a(r.g),t.answers(r.g));
  end loop;
end $$;
reset role;
update public.assignments set questions=jsonb_set(questions,'{1,options,0}','"Başka şık"') where id=t.a(3);
set role anon;
do $$ begin
  assert t.err('M',t.a(3),t.picks(3,6))='OYUN_YOK';
  perform public.submit_assignment('t-U',t.a(3),t.answers(3));
end $$;
reset role;
update public.assignments set questions=q from t.bank where id=aid and g=3;
update public.assignments set opens_at=now()+interval '1 hour' where id=t.a(3);
update public.assignments set closes_at=now()-interval '1 hour' where id=t.a(4);
set role anon;
do $$ begin
  assert t.err('M',t.a(3),t.picks(3,6))='SET_KAPALI';
  assert t.err('F',t.a(4),t.picks(4,6))='SET_KAPALI';
end $$;
reset role;
update public.assignments set opens_at=now()-interval '1 day', closes_at=now()+interval '1 day';
update public.submissions set source='kagit' where id=t.sub('X');
update public.submissions set answers=answers-'q40' where id=t.sub('Y');
update public.submissions set result_items=result_items#-'{49,ok}' where id=t.sub('K');
create table t.before as select id,odev_private.balance(id) as stars from public.students;
set role anon;
do $$ declare
  p jsonb; r jsonb; n text; f record; gr int;
begin
  foreach n in array array['old','yok',null] loop
    assert t.err(n,t.a(3),t.picks(3,6))='OTURUM_YOK';
  end loop;
  assert t.err('B',t.a(3),t.picks(3,6))='SET_KAPALI';
  assert t.err('M',t.a(4),t.picks(4,6))='SET_KAPALI';
  assert t.err('M','00000000-0000-0000-0000-000000000003',t.picks(3,6))='OYUN_YOK';
  foreach n in array array['X','Y','Z','U'] loop
    assert t.err(n,t.a(3),t.picks(3,6))='TESLIM_YOK',n;
  end loop;
  assert t.err('K',t.a(4),t.picks(4,6))='TESLIM_YOK';
  foreach p in array array[null,'{}','"3"','true','null','[]','[0,1,2,0,1]','[0,1,2,0,1,2,3]',
      '[0,1,2,0,1,null]','[{},1,2,0,1,0]','["0",1,2,0,1,0]','[true,1,2,0,1,0]',
      '[[],1,2,0,1,0]','[-1,1,2,0,1,0]','[0.25,1,2,0,1,0]','[1e80,1,2,0,1,0]']::jsonb[] loop
    assert t.err('M',t.a(3),p)='CEVAP_GECERSIZ',p::text;
  end loop;
  foreach gr in array array[3,4] loop
    n := case gr when 3 then 'M' else 'F' end;
    for f in select pos,jsonb_array_length(qn->'options') sz from t.bank,
       jsonb_array_elements(cup) with ordinality x(qn,pos) where g=gr loop
      assert t.err(n,t.a(gr),jsonb_set(t.picks(gr,6),array[(f.pos-1)::text],to_jsonb(f.sz)))='CEVAP_GECERSIZ';
    end loop;
    for i in 0..6 loop
      r := public.save_winter_round('t-'||n,t.a(gr),t.picks(gr,i));
      assert jsonb_array_length(r)=1 and (r#>>'{0,score}')::int=i and r#>>'{0,mine}'='true';
    end loop;
    assert (select count(*)=7 from jsonb_object_keys(r->0));
    assert (r->0) ?& array['score','rank','mine','display_name','seed','equipped','animal'];
    assert r#>>'{0,seed}' ~ '^[0-9a-f]{64}$' and r#>'{0,equipped}'='{"pet":"pet_capybara"}';
  end loop;
  perform public.save_winter_round('t-N',t.a(3),t.picks(3,6));
  perform public.save_winter_round('t-P',t.a(3),t.picks(3,3));
  r := public.save_winter_round('t-M',t.a(3),t.picks(3,1));
  assert jsonb_array_length(r)=3 and r#>>'{0,score}'='6' and r#>>'{1,rank}'='1'
    and r#>>'{1,mine}'='false' and r#>>'{2,rank}'='3' and r#>>'{2,score}'='3';
  perform public.save_winter_round('t-D',t.a(3),t.picks(3,6));
end $$;
reset role;
insert into odev_private.test_profiles(student_id,pin_hash)
  select id,'$2a$'||repeat('a',56) from public.students where display_name='D';
update public.submissions set answers=jsonb_set(answers,'{q40}','99'),
  result_items=jsonb_set(result_items,'{39,given}','99') where id=t.sub('N');
set role anon;
do $$ declare r jsonb; begin
  assert t.err('D',t.a(3),t.picks(3,6))='OTURUM_YOK';
  assert t.err('N',t.a(3),t.picks(3,6))='TESLIM_YOK';
  r := public.save_winter_round('t-M',t.a(3),t.picks(3,0));
  assert jsonb_array_length(r)=2 and r#>>'{1,rank}'='2' and r#>>'{1,display_name}'='P';
end $$;
reset role;
do $$ begin
  assert not exists(select from t.before where stars<>odev_private.balance(id));
  assert not exists(select from odev_private.star_scores);
  assert not exists(select from odev_private.ice_entries);
  assert not exists(select from odev_private.review_scores);
end $$;
SQL
  # P'nin altı eşzamanlı turundan en iyisi kalır. Bekleyen yedinci turdan
  # önce çıkış kesinleşirse altı puan yazılamaz.
  pids=()
  for n in 1 5 0 4 2 3; do
    sql -c "set role anon; select public.save_winter_round('t-P',t.a(3),t.picks(3,$n))" >/dev/null &
    pids+=($!)
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
  PGDATABASE=$db sql >/dev/null <<'SQL' &
begin;
select id from public.students where display_name='P' for update;
\! touch "$PGHOST/$PGDATABASE.locked"
do $$ begin
  for i in 1..500 loop
    perform pg_stat_clear_snapshot();
    if exists (select from pg_stat_activity where application_name='winter_wait'
               and pg_backend_pid()=any(pg_blocking_pids(pid))) then return; end if;
    perform pg_sleep(0.01);
  end loop;
  raise exception 'İkinci bağlantı kilidi beklemedi';
end $$;
select public.student_logout('t-P');
commit;
SQL
  holder=$!
  for ((i=0; i<500; i++)); do [[ -f $tmp/$db.locked ]] && break; sleep 0.01; done
  [[ -f $tmp/$db.locked ]] || { wait "$holder"; exit 1; }
  outcome=$(PGAPPNAME=winter_wait sql -Atc "set role anon; select t.err('P',t.a(3),t.picks(3,6))")
  wait "$holder"
  [[ $outcome == OTURUM_YOK ]] || { echo "Çıkış yarışı: $outcome" >&2; exit 1; }
  sql -f "$mig"
  sql <<'SQL'
do $$ begin
  assert (select best_score from odev_private.winter_scores where submission_id=t.sub('P'))=5;
end $$;
set role anon;
do $$ begin
  assert public.save_winter_round('t-F',t.a(4),t.picks(4,0))#>>'{0,score}'='6';
end $$;
reset role;
revoke execute on function public.save_winter_round(text,uuid,jsonb) from anon;
SQL
  sql -f "$mig"
  sql <<'SQL'
do $$ begin
  assert not has_function_privilege('anon','public.save_winter_round(text,uuid,jsonb)','execute');
end $$;
SQL
  sql -c 'grant execute on function public.save_winter_round(text,uuid,jsonb) to anon'
  if [[ $db == yukselt ]]; then
    sql -f supabase/tests/guncel-kupa-gecmis.sql
    sql -f supabase/tests/guncel-kupa-kilit.sql >/dev/null &
    holder=$!
    for ((i=0; i<300; i++)); do [[ -f $tmp/kupa-locked ]] && break; sleep .01; done
    [[ -f $tmp/kupa-locked ]] || { wait "$holder"; exit 1; }
    PGAPPNAME=kupa_install sql -f "$cup" >"$tmp/active.log" 2>&1 &
    install_pid=$!
    sql <<'SQL'
do $$ begin
  for i in 1..200 loop
    perform pg_stat_clear_snapshot();
    if exists(select from pg_stat_activity where application_name='kupa_install' and wait_event_type='Lock') then
      return;
    end if;
    perform pg_sleep(.005);
  end loop;
  raise exception '0058 kilidi beklemedi';
end $$;
SQL
    PGAPPNAME=kupa_last_save sql -Atc "set role anon; select public.multiplication_race('t-K','save','[1]')->>'state'" >"$tmp/last" &
    last_pid=$!
    wait "$holder"
    wait "$last_pid"
    if wait "$install_pid" || ! grep -q CARPMA_TURU_AKTIF "$tmp/active.log"; then
      tail -10 "$tmp/active.log" >&2
      exit 1
    fi
    sql <<'SQL'
do $$ begin
  assert has_function_privilege('anon','public.multiplication_race(text,text,jsonb)','execute');
  assert public.multiplication_race('t-K','read','[]')->>'state'='finished';
  assert (select answers='[1]' from odev_private.multiplication_runs
    where student_id=(select id from public.students where display_name='K'));
  assert to_regclass('odev_private.multiplication_awards') is null;
end $$;
SQL
  fi
  sql -f "$cup"
  sql -f supabase/tests/guncel-kupa.sql
  if [[ $db == yukselt ]]; then
    sql <<'SQL'
do $$ declare cid uuid := (select id from public.classes where code='A'); begin
  assert (select odev_private.balance(id)=13 from public.students where display_name='C1');
  begin
    update odev_private.multiplication_runs set correct=0 where class_id=cid;
    raise exception 'Kapanan tur güncellendi';
  exception when raise_exception then assert sqlerrm='OYUN_YOK'; end;
  -- Kısmi başarıda tüm ödül ve kapanış kayıtları geri alınmalı.
  begin
    update public.students set stars_bonus=2147483647 where display_name='C2';
    perform odev_private.settle_multiplication(cid);
    raise exception 'Taşmada ödeme tamamlandı';
  exception when numeric_value_out_of_range then null; end;
  assert not exists(select from odev_private.multiplication_settlements);
  assert not exists(select from odev_private.multiplication_awards);
end $$;
SQL
    pids=()
    for n in 1 2 3 4; do
      sql -Atc "select odev_private.settle_multiplication(id) from public.classes where code='A'" > "$tmp/odul-$n" &
      pids+=($!)
    done
    for pid in "${pids[@]}"; do wait "$pid"; done
    cmp <(sort "$tmp"/odul-*) <(printf '0\n0\n0\n3\n')
    sql <<'SQL'
do $$ begin
  assert (select array_agg(stars_bonus order by display_name) = array[13,13,9,7,7]
    from public.students where display_name like 'C%');
  assert (select odev_private.balance(id)=19 from public.students where display_name='C1');
  assert (select count(*)=3 from odev_private.multiplication_awards);
  assert not exists(select from public.students where display_name like 'B_' and stars_bonus<>7);
  assert odev_private.settle_multiplication((select id from public.classes where code='B'))=3;
  assert (select array_agg(stars_bonus order by display_name) = array[13,11,9]
    from public.students where display_name like 'B_');
end $$;
SQL
  fi
  sql <<'SQL'
revoke execute on function public.student_current_cup(text) from anon;
revoke execute on function public.teacher_current_cups(text) from authenticated;
SQL
  sql -f "$cup"
  sql <<'SQL'
do $$ begin
  assert not has_function_privilege('anon','public.student_current_cup(text)','execute');
  assert not has_function_privilege('authenticated','public.teacher_current_cups(text)','execute');
  assert not has_function_privilege('anon','public.student_ice_prizes(text)','execute');
  assert public.student_current_cup('t-M')->>'title'='Yeni Kupa';
  if exists(select from odev_private.multiplication_settlements) then
    assert odev_private.settle_multiplication((select id from public.classes where code='A'))=0;
    assert (select count(*)=6 from odev_private.multiplication_awards);
    assert (select odev_private.balance(id)=19 from public.students where display_name='C1');
  end if;
end $$;
SQL
  echo "$db · 0058 güncel kupa, erişim, iki görünüm, yeni kayıt, tekrar kurulum ve ödül denetimleri geçti."
  echo "$db · 0057 iki sınıf, tam teslim, yetki, sıralama, gizlilik, eşzamanlı tur, çıkış, tekrar kurulum ve ödülsüzlük geçti."
done
