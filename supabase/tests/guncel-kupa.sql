-- scripts/pg-kis-kupasi-test.sh tarafından kurulan yapay sınıflar ve teslimler.
set plpgsql.check_asserts=on;
do $$ declare
  r regrole;
  f regprocedure;
  t regclass;
begin
  assert not exists(select from odev_private.multiplication_settlements);
  assert not exists(select from odev_private.multiplication_awards);
  assert has_function_privilege('anon','public.save_review_round(text,uuid,jsonb)','execute');
  foreach r in array array['anon','authenticated','disarida']::regrole[] loop
    assert has_function_privilege(r,'public.student_current_cup(text)','execute')=(r='anon'::regrole);
    assert has_function_privilege(r,'public.teacher_current_cups(text)','execute')=(r='authenticated'::regrole);
    foreach f in array array['public.multiplication_race(text,text,jsonb)','public.teacher_multiplication_ranks(text)',
      'public.student_ice_prizes(text)','public.save_star_round(text,uuid,jsonb)',
      'odev_private.settle_multiplication(uuid)','odev_private.cup_ranks(public.assignments)',
      'odev_private.current_cup(uuid,integer,uuid,timestamptz)',
      'odev_private.current_cup_id(uuid,integer,timestamptz)']::regprocedure[] loop
      assert not has_function_privilege(r,f,'execute'),f::text;
    end loop;
    foreach t in array array['odev_private.multiplication_settlements','odev_private.multiplication_awards',
      'odev_private.cup_events']::regclass[] loop
      assert (select relrowsecurity from pg_class where oid=t);
      assert not has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger');
    end loop;
  end loop;
  assert not (select prosecdef from pg_proc where oid='odev_private.settle_multiplication(uuid)'::regprocedure);
  assert not exists (select from pg_proc where oid in ('public.student_current_cup(text)'::regprocedure,
    'public.teacher_current_cups(text)'::regprocedure)
    and (not prosecdef or proconfig is distinct from array['search_path=pg_catalog']));
end $$;
update odev_private.test_profiles set pin_hash=extensions.crypt('1111',extensions.gen_salt('bf',4))
  where student_id=(select id from public.students where display_name='D');
-- İki geçerli tur aynı skorda. Test profilinin ve bozulmuş teslimlerin puanı gelmez.
update odev_private.winter_scores set best_score=6 where submission_id=t.sub('P');
grant usage on schema t to authenticated;
create table t.student_views as select public.student_current_cup('t-M') g3,public.student_current_cup('t-F') g4;
grant select on t.student_views to authenticated;
set role anon;
do $$ declare c jsonb; tok text; begin
  foreach tok in array array['t-P','t-old','t-D','t-yok',null] loop
    begin
      perform public.student_current_cup(tok);
      raise exception 'Geçersiz oturum kabul edildi';
    exception when raise_exception then assert sqlerrm='OTURUM_YOK',sqlerrm; end;
  end loop;
  assert public.student_current_cup('t-B') is null;
  c := public.student_current_cup('t-M');
  assert c->>'id'=t.a(3)::text and c->>'grade'='3' and c->>'title'='Bilgi Kupası' and c->>'open'='true';
  assert c->'maxScore'='6' and (c->>'opensAt')::timestamptz<now() and (c->>'closesAt')::timestamptz>now();
  assert (select count(*)=9 from jsonb_object_keys(c)) and c->>'entry'='winter';
  assert public.student_current_cup('t-Z')->>'entry'='homework';
  assert c->'rows'='[{"rank":1,"display_name":"M","score":6,"mine":true},{"rank":1,"display_name":"P","score":6,"mine":false}]',c::text;
  assert public.student_current_cup('t-Z')#>>'{rows,0,mine}'='false';
  assert public.student_current_cup('t-F')#>>'{rows,0,display_name}'='F';
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$ declare r jsonb; begin
  begin
    perform public.teacher_current_cups('B');
    raise exception 'Başka öğretmen kabul edildi';
  exception when raise_exception then assert sqlerrm='YETKISIZ'; end;
  r := public.teacher_current_cups('A');
  assert r=(select jsonb_build_array(jsonb_set(g3-'entry','{rows,0,mine}','false'),jsonb_set(g4-'entry','{rows,0,mine}','false'))
            from t.student_views),r::text;
  r := public.teacher_test_login('A',(select (x->>'id')::uuid from jsonb_array_elements(public.teacher_test_profiles('A')) x
                                    where x->>'display_name'='D'),'1111');
  assert r ?& array['test_profile','snapshot'] and not r ? 'prizes';
end $$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$ begin assert public.teacher_current_cups('B')='[]'; end $$;
reset role;
reset request.jwt.claim.sub;

-- Alakasız yeni ödev, henüz açılmamış kupa ve kapanan son kupa.
update public.assignments set opens_at=now()-interval '1 minute' where title='Kopya';
update public.assignments set closes_at=now()-interval '1 hour' where id=t.a(4);
update public.assignments set opens_at=now()+interval '1 hour' where id=t.a(3);
do $$ declare c jsonb; begin
  assert public.student_current_cup('t-M') is null;
  c:=public.student_current_cup('t-F');
  assert c->>'open'='false' and c->>'entry'='closed' and c#>>'{rows,0,display_name}'='F';
end $$;
update public.assignments set opens_at=now()-interval '1 day' where id=t.a(3);
insert into public.assignments(id,class_id,grade,title,opens_at,closes_at,questions)
  select '00000000-0000-0000-0000-000000000058',class_id,3,'Yeni',now()+interval '1 hour',closes_at,questions
    from public.assignments where id=t.a(3);
insert into odev_private.cup_events
  select '00000000-0000-0000-0000-000000000058',grade,'Yeni Kupa',signature,sizes,answers
    from odev_private.cup_events where assignment_id=t.a(3);
do $$ begin assert public.student_current_cup('t-M')->>'id'=t.a(3)::text; end $$;
update public.assignments set opens_at=now()-interval '30 minutes' where title='Yeni';
set role anon;
do $$ declare
  c jsonb;
  next_id uuid := '00000000-0000-0000-0000-000000000058';
begin
  c:=public.student_current_cup('t-M');
  assert c->>'entry'='homework' and c->>'id'=next_id::text and c->>'title'='Yeni Kupa' and c->'rows'='[]';
  assert t.err('M',t.a(3),t.picks(3,6))='OYUN_YOK';
  perform public.submit_assignment('t-M',next_id,t.answers(3));
  assert public.student_current_cup('t-M')->>'entry'='winter';
  perform public.save_winter_round('t-M',next_id,t.picks(3,4));
  assert public.student_current_cup('t-M')#>>'{rows,0,score}'='4';
  assert public.student_current_cup('t-B') is null;
end $$;
reset role;
-- Kayıtlı olmayan bir ödev daha yeni olsa da kupa başlatma hakkını değiştirmez.
do $$ begin
  assert public.student_current_cup('t-M')->>'entry'='winter';
  update odev_private.cup_events set answers[1]=0 where title='Yeni Kupa';
  assert public.student_current_cup('t-M')->>'entry'='unavailable';
  update odev_private.cup_events set answers[1]=1 where title='Yeni Kupa';
end $$;
update public.assignments set closes_at=now()-interval '10 minutes' where title='Yeni';
do $$ declare c jsonb; begin
  c:=public.student_current_cup('t-M');
  assert c->>'title'='Yeni Kupa' and c->>'open'='false' and c#>>'{rows,0,score}'='4';
end $$;
