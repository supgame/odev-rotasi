#!/usr/bin/env bash
# Yalnız yeni bir yerel kümede. Ağ, uygulama ortamı ve var olan veritabanı kullanılmaz.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ ! -f .check/pg19-env ]] || source .check/pg19-env
unset PGDATABASE PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
tmp=$(mktemp -d /tmp/rota-star.XXXXXX)
cleanup() {
  pg_ctl -D "$tmp/data" -m immediate stop >/dev/null 2>&1 || true
  python3 -c 'import shutil,sys; shutil.rmtree(sys.argv[1])' "$tmp"
}
trap cleanup EXIT
export PGHOST=$tmp PGUSER=postgres PGPORT=5432
initdb -D "$tmp/data" -U postgres -A trust --locale=C -E UTF8 > "$tmp/init.log"
pg_ctl -D "$tmp/data" -l "$tmp/pg.log" -o "-h '' -k $tmp -c fsync=off" -w start >/dev/null
sql() {
  local db=$1
  shift
  psql -h "$tmp" -U postgres -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"
}
mig=supabase/migrations/0050_yildiz_oyunu.sql
full=supabase/KURULUM_TEK_SEFER.sql
cmp <(sed -n '/^-- 0050:/,/^commit;$/p' "$full") "$mig"
ice_mig=supabase/migrations/0052_buz_kupalari.sql
if [[ ${ICE_TEST:-0} == 1 ]]; then
  cmp <(sed -n '/^-- 0052:/,/^commit;$/p' "$full") "$ice_mig"
fi
sql postgres <<'SQL'
create role anon;
create role authenticated;
create role disarida;
create database yukselt;
create database kurulum;
SQL

# Kaynak verilmediyse yalnız geçici kopyalarda iki imzayı yapay sorularla değiştir.
source_bank=${1:-src/review/starAssignments.json}
if [[ $# -gt 0 && $1 != --synthetic && ! -f $1 ]]; then echo "Soru dosyası bulunamadı" >&2; exit 1; fi
python3 - "$source_bank" "$tmp" "$mig" "$full" <<'PY'
import json, pathlib, re, sys
src, tmp, mig, full = map(pathlib.Path, sys.argv[1:])
rounds = json.loads(pathlib.Path('src/review/starRounds.json').read_text())
if src.is_file():
    bank = json.loads(src.read_text())
    print("40 + 40 açık soru, gerçek SQL imzaları")
else:
    bank = {g: [dict(id=f'q{i}', type='mc', text=f'Sınıf {g}, soru {i}', options=['A','B','C']) for i in range(1,41)] for g in ('3','4')}
    print("Yapay 40 + 40 soru, yalnız geçici SQL kopyalarında yapay imzalar")
sql = pathlib.Path('supabase/migrations/0053_odev_surumu.sql').read_text()
for g in ('3','4'):
    assert len(bank[g]) == 40 and len(rounds[g]) == 6
    sizes, keys = [[int(n) for n in seq.split(',')] for seq in re.search(
        rf"v_set.grade = {g} then\s+v_sizes := array\[([\d,]+)\];\s+v_key := array\[([\d,]+)\];", sql).groups()]
    assert sizes == [len(q['options']) for q in rounds[g]] and keys == [q['answer'] for q in rounds[g]]
    assert all(0 <= k < n for k,n in zip(keys,sizes))
    bank[g] = [{k:q[k] for k in ('id','type','text','options')} for q in bank[g]]
legacy = {k:json.loads(pathlib.Path('src/review/'+k+'.json').read_text())['3'] for k in ('bank','week')}
def literal(x):
    return "'" + json.dumps(x, ensure_ascii=False).replace("'", "''") + "'::jsonb"
(tmp/'fixture.sql').write_text("create schema t; grant usage on schema t to anon;\n"
    "create table t.raw as select "+literal(bank)+" as bank, "+literal(rounds)+" as rounds, "+literal(legacy)+" as legacy;\n")
PY
if [[ ! -f $source_bank ]]; then
  sql postgres -f "$tmp/fixture.sql"
  sql postgres -At <<'SQL' >"$tmp/signatures"
select grade, encode(sha256(convert_to(questions::text,'UTF8')),'hex')
  from t.raw, jsonb_each(bank) e(grade,questions) order by grade;
SQL
  python3 - "$tmp" "$mig" "$full" <<'PY'
import pathlib,re,sys
tmp,mig,full = map(pathlib.Path,sys.argv[1:])
for p in (mig,full):
    sql = p.read_text()
    for line in (tmp/'signatures').read_text().splitlines():
        g,h = line.split('|')
        sql,n = re.subn(f"when {g} then '[0-9a-f]{{64}}'",f"when {g} then '{h}'",sql)
        assert n == 1
        if p == full:
            sql,n = re.subn(rf"(when {g} then array\[')[0-9a-f]{{64}}'", rf"\g<1>{h}'", sql)
            assert n == 1
    (tmp/p.name).write_text(sql)
PY
  mig="$tmp/${mig##*/}"
  full="$tmp/${full##*/}"
fi

for db in yukselt kurulum; do
  sql "$db" <<'SQL'
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
SQL
  if [[ $db == yukselt ]]; then
    for m in supabase/migrations/*.sql; do
      [[ ${m##*/} < 0050_ ]] || continue
      cat "$m"; printf '\n'
    done | sql "$db" > "$tmp/install.log"
  else
    # Bu tarihsel senaryo, 0058’de kapatılan yarışma girişlerini açıkken sınar.
    sed '/^-- 0058:/,$d' "$full" | sql "$db" > "$tmp/install.log"
    if [[ ${ICE_TEST:-0} != 1 ]]; then
      for old in mangala sohbetsiz_bes_hane ogrenci_onizleme; do
        sql "$db" -f "supabase/tests/$old.sql" > "$tmp/$old.log"
      done
      echo 'Mangala, oturum ve öğretmen önizleme senaryoları geçti.'
    fi
  fi
  sql "$db" -f "$tmp/fixture.sql" -f supabase/tests/yildiz_veri.sql
  if [[ $db == yukselt ]]; then
    # Tarihsel 0050 ve 0052, 4. sınıfın grafik turunda üç seçenek kullanır.
    sql "$db" -c "update t.bank set game = game #- '{3,options,3}' where grade=4"
    sql "$db" -f "$mig"
  fi
  if [[ ${ICE_TEST:-0} == 1 ]]; then
    source scripts/pg-ice-awards-test.sh
    continue
  fi
  sql "$db" -f supabase/tests/yildiz_oyunu.sql

  # İki bağlantıyla kilidin gerçekten beklendiğini doğrula.
  sql "$db" <<'SQL'
create function t.wait_for_peer() returns void language plpgsql as $$
begin
  for i in 1..500 loop
    perform pg_stat_clear_snapshot();
    if exists (select from pg_stat_activity where application_name='star_wait' and pg_backend_pid()=any(pg_blocking_pids(pid))) then
      return;
    end if;
    perform pg_sleep(0.01);
  end loop;
  raise exception 'İkinci bağlantı kilidi beklemedi';
end $$;
SQL
  await_lock() {
    for ((i=0; i<500; i++)); do [[ -f $tmp/$db.$1 ]] && return 0; sleep 0.01; done
    wait "$holder"; exit 1
  }

  # Öğretmen, sürümü değiştirirken henüz kesinleşmemiş teslimi bekler. Eski cevaplar oyunu açamaz.
  PGDATABASE=$db sql "$db" >/dev/null <<'SQL' &
begin;
set local role anon;
select public.submit_assignment('t-U',t.id('OPTION3'),(select answers from t.bank where grade=3));
reset role;
\! touch "$PGHOST/$PGDATABASE.submitted"
select t.wait_for_peer();
commit;
SQL
  holder=$!
  await_lock submitted
  PGAPPNAME=star_wait sql "$db" <<'SQL'
begin;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
set local role authenticated;
update public.assignments a set questions=b.questions from public.assignments b where a.title='OPTION3' and b.title='A3';
commit;
set role anon;
do $$ begin assert t.err('U','OPTION3',t.picks(3,6))='TESLIM_YOK'; end $$;
SQL
  wait "$holder"

  # Oturum geçerliyken gelen istek öğrenci kilidinde beklesin. Çıkış önce kesinleşirse yazamasın.
  PGDATABASE=$db sql "$db" >/dev/null <<'SQL' &
begin;
select id from public.students where id=t.id('F') for update;
\! touch "$PGHOST/$PGDATABASE.locked"
select t.wait_for_peer();
select public.student_logout('t-F');
commit;
SQL
  holder=$!
  await_lock locked
  outcome=$(PGAPPNAME=star_wait sql "$db" -Atc "set role anon; select t.err('F','A4',t.picks(4,0))")
  wait "$holder"
  [[ $outcome == OTURUM_YOK ]] || { echo "Çıkış yarışı: $outcome" >&2; exit 1; }

  # Aynı teslim için eşzamanlı ilk tur, tekrar ve geri alma.
  pids=()
  for n in 3 1 5 0 4 2; do
    sql "$db" -c "set role anon; select t.play('R','A3',t.picks(3,$n))" > /dev/null & pids+=($!)
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
  sql "$db" <<'SQL'
do $$ begin
  assert (select best_score from odev_private.star_scores where submission_id = t.sub('R','A3')) = 5;
end $$;
begin;
set local role anon;
select t.play('R','A3',t.picks(3,6)) is not null as kayit;
rollback;
create table t.best as table odev_private.star_scores;
SQL
  sql "$db" -f "$mig"
  sql "$db" <<'SQL'
do $$ begin
  assert (select best_score from odev_private.star_scores where submission_id = t.sub('R','A3')) = 5;
  assert not exists (select from t.best b full join odev_private.star_scores s using (submission_id)
                     where b.best_score is distinct from s.best_score);
  assert has_function_privilege('anon','public.save_star_round(text,uuid,jsonb)','execute');
  assert t.err('U','OPTION3',t.picks(3,6))='TESLIM_YOK', 'Tekrar kurulum eski sürüm korumasını kaldırdı';
end $$;
revoke execute on function public.student_home(text) from anon;
SQL
  sql "$db" -f "$mig"
  sql "$db" <<'SQL'
do $$ begin assert not has_function_privilege('anon','public.save_star_round(text,uuid,jsonb)','execute'); end $$;
grant execute on function public.student_home(text) to anon;
SQL
  sql "$db" -f "$mig"
  sql "$db" -c "do \$\$ begin assert not has_function_privilege('anon','public.save_star_round(text,uuid,jsonb)','execute'); end \$\$;"
  echo "$db · yetkiler, puan, yalıtım, yarış, geri alma, tekrar uygulama ve bakım kilidi geçti."
done
