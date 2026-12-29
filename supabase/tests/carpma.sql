-- Yalnız scripts/pg-carpma-test.sh içindeki geçici kümede çalıştırılır.
create schema t;
grant usage on schema t to anon;
create table t.bank as select :'pairs'::jsonb as pairs;
grant select on t.bank to anon;
insert into auth.users values ('00000000-0000-0000-0000-000000000002');
insert into public.classes(name,code,teacher_id) values
  ('Bir','A','00000000-0000-0000-0000-000000000001'),
  ('İki','B','00000000-0000-0000-0000-000000000002');
insert into public.students(class_id,display_name,animal,grade)
  select c.id,n,'none',case when n='U' then 3 else 4 end
  from unnest(array['A','B','C','D','E','F','U','R','L','X']) n
  join public.classes c on c.code = case when n='X' then 'B' else 'A' end;
insert into public.student_sessions(token,student_id) select display_name,id from public.students;
insert into public.student_sessions(token,student_id,created_at,expires_at)
  select 'old',id,now()-interval '2 days',now()-interval '1 day' from public.students where display_name='A';
insert into public.student_sessions(token,student_id) select 'A2',id from public.students where display_name='A';
create function t.err(tok text, act text, answers jsonb) returns text language plpgsql as $$
begin
  perform public.multiplication_race(tok,act,answers);
  return 'OK';
exception when others then return sqlerrm;
end $$;
create function t.key(qs jsonb) returns jsonb language sql as $$
  select jsonb_agg((q->>0)::int * (q->>1)::int order by n)
  from jsonb_array_elements(qs) with ordinality x(q,n)
$$;

do $$ declare r text; begin
  foreach r in array array['anon','authenticated','disarida'] loop
    assert has_schema_privilege(r,'odev_private','usage') = (r='authenticated');
    assert not has_table_privilege(r,'odev_private.multiplication_runs','select,insert,update,delete');
    assert not has_function_privilege(r,'odev_private.multiplication_ranks(uuid,uuid,timestamptz)','execute');
    assert has_function_privilege(r,'public.multiplication_race(text,text,jsonb)','execute') = (r='anon');
    assert has_function_privilege(r,'public.teacher_multiplication_ranks(text)','execute') = (r='authenticated');
  end loop;
end $$;

set role anon;
do $$ declare a jsonb; b jsonb; q jsonb; v jsonb; k jsonb; begin
  assert t.err('old','read','[]')='OTURUM_YOK' and t.err('unknown','start','[]')='OTURUM_YOK';
  assert t.err('U','read','[]')='OYUN_YOK' and t.err('U','start','[]')='OYUN_YOK';
  assert t.err('A','reset','[]')='ISLEM_GECERSIZ' and t.err('A',null,'[]')='ISLEM_GECERSIZ';
  assert t.err('A','start','[1]')='CEVAP_GECERSIZ' and t.err('A','read',null)='CEVAP_GECERSIZ';
  a := public.multiplication_race('A','save','[1]');
  assert abs((a->>'serverMs')::bigint - extract(epoch from clock_timestamp())*1000) < 1000;
  assert a - 'serverMs'='{"state":"ready","remainingMs":300000,"questions":[],"answers":[],"rows":[]}';
  a := public.multiplication_race('A','start','[]');
  assert abs((a->>'serverMs')::bigint - extract(epoch from clock_timestamp())*1000) < 1000;
  q := a->'questions';
  assert a->>'state'='playing' and a->>'remainingMs'='300000' and a->'rows'='[]' and a->'answers'='[]';
  assert jsonb_array_length(q)=20 and (select count(distinct x)=20 from jsonb_array_elements(q) x);
  assert (select array_agg(x order by x) from jsonb_array_elements(q) x)
       = (select array_agg(x order by x) from t.bank,jsonb_array_elements(pairs) x);
  b := public.multiplication_race('B','start','[]');
  assert q <> b->'questions';
  foreach v in array array[null,'{}','[null]','["0"]','[true]','[-1]','[0.5]','[10000]',
                          to_jsonb(array_fill(1,array[21]))]::jsonb[] loop
    assert t.err('A','save',v)='CEVAP_GECERSIZ', v::text;
  end loop;
  assert public.multiplication_race('A','read','[]')->'answers'='[]';
  k := t.key(q);
  assert public.multiplication_race('A','save',jsonb_build_array(k->0))->'answers'=jsonb_build_array(k->0);
  v := jsonb_build_array(k->0,k->1);
  assert public.multiplication_race('A2','save',v)->'answers'=v;
  assert public.multiplication_race('A','save',v)->'answers'=v;
  assert public.multiplication_race('A','save',jsonb_build_array(k->0))->'answers'=v;
  assert public.multiplication_race('A','save','[1,2,3]')->'answers'=v;
  a := public.multiplication_race('A2','start','[]');
  assert a->'answers'=v and a->'questions'=q and a->'rows'='[]';
  assert public.multiplication_race('B','read','[]')->'answers'='[]';
  assert public.multiplication_race('X','start','[]')->'rows'='[]';
  assert public.multiplication_race('X','save',to_jsonb(array_fill(0,array[20])))#>>'{rows,0,name}'='X';
  assert public.multiplication_race('F','read','[]')->'rows'='[]';
end $$;
reset role;

-- Son yanıt sunucu saatine göre yukarı yuvarlanır. Başlat, kaydet, yeniden giriş sıfırlamaz.
update odev_private.multiplication_runs set started_at=clock_timestamp()-interval '42.01 seconds'
  where student_id=(select id from public.students where display_name='A');
set role anon;
do $$ declare a jsonb; k jsonb; begin
  a := public.multiplication_race('A','start','[]');
  assert (a->>'remainingMs')::int between 257000 and 257990;
  k := t.key(a->'questions');
  a := public.multiplication_race('A','save',k);
  assert a='{"state":"finished","remainingMs":0,"questions":[],"answers":[],
             "rows":[{"rank":1,"name":"A","mine":true,"correct":20,"seconds":43,"points":20257}]}', a::text;
  assert public.multiplication_race('A2','start','[]')=a;
  assert public.multiplication_race('A','save','[0]')=a;
  assert public.multiplication_race('B','read','[]')#>>'{rows,0,mine}'='false';
  assert public.multiplication_race('F','read','[]')#>>'{rows,0,name}'='A';
end $$;
do $$ declare n text; k jsonb; begin
  foreach n in array array['B','C','D','E'] loop
    k := t.key(public.multiplication_race(n,'start','[]')->'questions');
    if n='E' then k := k - 19; else k := jsonb_set(k,'{19}','0'); end if;
    perform public.multiplication_race(n,'save',k);
  end loop;
end $$;
reset role;
update odev_private.multiplication_runs r set seconds=case when s.display_name='D' then 15 else 14 end
  from public.students s where r.student_id=s.id and s.display_name in ('B','C','D');
-- Son yanıtı gerçekten doğru ön ekle yolla. Yalnız süre sınırı geç kaydı durdurmalı.
create table t.late as select t.key(r.questions) as full_key
  from odev_private.multiplication_runs r join public.students s on s.id=r.student_id where s.display_name='E';
grant select on t.late to anon;
update odev_private.multiplication_runs r set started_at=clock_timestamp()-interval '300 seconds'
  from public.students s where r.student_id=s.id and s.display_name='E';
update public.students set display_name='Yeni' where display_name='E';

set role authenticated;
do $$ begin
  begin
    perform public.teacher_multiplication_ranks('A');
    assert false;
  exception when raise_exception then assert sqlerrm='YETKISIZ'; end;
end $$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$ declare rows_ jsonb; begin
  begin
    perform public.teacher_multiplication_ranks('B');
    assert false;
  exception when raise_exception then assert sqlerrm='YETKISIZ'; end;
  rows_ := public.teacher_multiplication_ranks('A');
  assert rows_='[{"rank":1,"name":"A","mine":false,"correct":20,"seconds":43,"points":20257},
                {"rank":2,"name":"B","mine":false,"correct":19,"seconds":14,"points":19286},
                {"rank":2,"name":"C","mine":false,"correct":19,"seconds":14,"points":19286},
                {"rank":4,"name":"D","mine":false,"correct":19,"seconds":15,"points":19285},
                {"rank":5,"name":"Yeni","mine":false,"correct":19,"seconds":300,"points":19000}]',rows_::text;
end $$;
reset role;
reset request.jwt.claim.sub;
set role anon;
do $$ declare a jsonb; begin
  a := public.multiplication_race('E','save',(select full_key from t.late));
  assert a->>'state'='finished' and a->'answers'='[]' and a->'questions'='[]' and a->>'remainingMs'='0';
  assert a#>'{rows,4}'='{"rank":5,"name":"Yeni","mine":true,"correct":19,"seconds":300,"points":19000}';
  assert public.multiplication_race('E','start','[]')=a;
  assert jsonb_array_length(public.multiplication_race('X','read','[]')->'rows')=1;
end $$;
reset role;

-- Sınıf veya düzey düzeltmesinden sonra eski sonuç başka gruba taşınmaz.
begin;
delete from public.student_sessions where token in ('B','C');
update public.students set class_id=(select id from public.classes where code='B') where display_name='B';
update public.students set grade=3 where display_name='C';
insert into public.student_sessions(token,student_id) select display_name,id from public.students where display_name in ('B','C');
set local role anon;
do $$ begin
  assert t.err('B','read','[]')='OYUN_YOK' and t.err('C','start','[]')='OYUN_YOK';
  assert jsonb_array_length(public.multiplication_race('X','read','[]')->'rows')=1;
  assert jsonb_array_length(public.multiplication_race('A','read','[]')->'rows')=3;
end $$;
rollback;
