-- scripts/pg-star-test.sh ile yalnız geçici kümede, yildiz_veri.sql ardından.
set plpgsql.check_asserts=on;
create function t.play(n text,k text,p jsonb) returns jsonb language sql as $$
  select public.save_star_round('t-'||n,t.id(k),p)
$$;
create function t.err(n text,k text,p jsonb) returns text language plpgsql as $$
begin
  perform t.play(n,k,p);
  return 'BAŞARI';
exception when raise_exception then return sqlerrm;
end $$;
create function t.rows(v jsonb) returns text language sql immutable as $$
  select string_agg(concat_ws('/',r->>'display_name',r->>'rank',r->>'score',r->>'mine'),' ' order by i)
  from jsonb_array_elements(v) with ordinality x(r,i)
$$;
do $$ declare
  f regprocedure := 'public.save_star_round(text,uuid,jsonb)';
  r regrole;
begin
  assert (select data=t.old_state() from t.snapshot), 'Yükseltme var olan verileri veya işlevleri değiştirdi';
  assert (select prosecdef and proconfig=array['search_path=pg_catalog'] and provolatile='v' from pg_proc where oid=f);
  assert (select relrowsecurity from pg_class where oid='odev_private.star_scores'::regclass);
  assert (select relrowsecurity from pg_class where oid='odev_private.star_origins'::regclass);
  assert not exists (select from odev_private.star_origins);
  foreach r in array array['anon','authenticated','disarida']::regrole[] loop
    assert has_function_privilege(r,f,'execute') = (r='anon'::regrole);
    assert not has_function_privilege(r,'odev_private.star_complete(public.submissions,jsonb)','execute');
    assert not has_function_privilege(r,'odev_private.star_record_origins()','execute');
    assert not has_function_privilege(r,'odev_private.star_package(integer,jsonb)','execute');
    assert not has_table_privilege(r,'odev_private.star_origins','select,insert,update,delete,truncate,references,trigger');
    assert not has_table_privilege(r,'odev_private.star_scores','select,insert,update,delete,truncate,references,trigger');
  end loop;
  begin
    insert into odev_private.star_scores values(t.sub('M','A3'),7);
    raise exception 'Yedi puan kabul edildi';
  exception when check_violation then null;
  end;
end $$;
set role anon;
do $$ declare
  ok jsonb := t.picks(3,6);
  a jsonb;
  k text;
  g int;
  r record;
  n text;
begin
  foreach n in array array['old','yok',null] loop
    assert t.err(n,'A3',ok)='OTURUM_YOK';
  end loop;
  foreach k in array array['A4','B3','FUT3','END3','yok',null] loop
    assert t.err('M',k,ok)='SET_KAPALI',k;
  end loop;
  assert t.err('B','A3',ok)='SET_KAPALI';
  foreach k in array array['bank','week','ID3','TEXT3','TYPE3','ORDER3','OPTION3','COUNT3','OTHER4'] loop
    assert t.err('M',k,ok)='OYUN_YOK',k;
  end loop;
  foreach n in array array['U','X','Y','Z'] loop
    assert t.err(n,'A3',ok)='TESLIM_YOK',n;
  end loop;
  foreach a in array array[null,'{}','"3"','true','null','[]','[0,1,2,0,1]','[0,1,2,0,1,2,3]',
      '[0,1,2,0,1,null]','[{},1,2,0,1,0]','["0",1,2,0,1,0]','[true,1,2,0,1,0]',
      '[[],1,2,0,1,0]','[-1,1,2,0,1,0]','[0.25,1,2,0,1,0]','[1e80,1,2,0,1,0]']::jsonb[] loop
    assert t.err('M','A3',a)='CEVAP_GECERSIZ',a::text;
  end loop;
  foreach k in array array['bank','week'] loop
    assert public.save_review_round('t-M',t.id(k),'[0,0,0,0,0,0]')#>>'{0,score}'='6';
  end loop;
  begin
    perform public.save_review_round('t-M',t.id('A3'),ok);
    raise exception 'Eski oyun yeni paketi kabul etti';
  exception when raise_exception then assert sqlerrm='OYUN_YOK';
  end;
  -- Her konumda son geçerli ve ilk geçersiz seçeneği kaynak dosyasından sınar.
  foreach g in array array[3,4] loop
    n:=case g when 3 then 'M' else 'F' end;
    for r in select (i-1)::text pos, jsonb_array_length(q->'options') len
             from t.bank,jsonb_array_elements(game) with ordinality x(q,i) where grade=g loop
      assert t.err(n,'A'||g,jsonb_set(t.picks(g,6),array[r.pos],to_jsonb(r.len)))='CEVAP_GECERSIZ';
    end loop;
  end loop;
end $$;
reset role;
do $$ begin assert not exists (select from odev_private.star_scores); end $$;
set role anon;
do $$ declare g int; n text; r record; v jsonb; seed text; begin
  foreach g in array array[3,4] loop
    n:=case g when 3 then 'M' else 'F' end;
    assert t.rows(t.play(n,'A'||g,t.picks(g,0)))=n||'/1/0/true';
    for r in select (i-1)::text pos, jsonb_array_length(q->'options') len
             from t.bank,jsonb_array_elements(game) with ordinality x(q,i) where grade=g loop
      perform t.play(n,'A'||g,jsonb_set(t.picks(g,6),array[r.pos],to_jsonb(r.len-1)));
    end loop;
    assert t.rows(t.play(n,'A'||g,t.picks(g,6)))=n||'/1/6/true';
  end loop;
  assert t.rows(t.play('B','B3',t.picks(3,5)))='B/1/5/true';
  assert t.rows(t.play('P','A3',t.picks(3,1)))='M/1/6/false P/2/1/true';
  v := t.play('N','A3',t.picks(3,6));
  assert t.rows(v)='M/1/6/false N/1/6/true P/3/1/false',v::text;
  assert t.rows(t.play('N','A3',t.picks(3,2)))=t.rows(v);
  assert not exists (select from jsonb_array_elements(v) x where
    (select array_agg(key order by key) from jsonb_object_keys(x) key) <>
      array['animal','display_name','equipped','mine','rank','score','seed']
    or x->>'seed' !~ '^[0-9a-f]{64}$' or x->'equipped' <> '{"pet":"pet_capybara"}'::jsonb);
  seed:=v#>>'{0,seed}';
  assert seed = t.play('M','A3',t.picks(3,0))#>>'{0,seed}';
  v:=t.play('M','ALT3',t.picks(3,2));
  assert t.rows(v)='M/1/2/true' and seed <> v#>>'{0,seed}';
end $$;
reset role;
do $$ begin
  assert (select data=t.old_state() from t.snapshot), 'Ödevler, teslimler, yıldızlar veya önceki işlevler değişti';
end $$;

-- Sonradan geçersiz hâle gelen teslim, kişinin kendisi ve arkadaşları için görünmez.
begin;
update public.submissions set source='kagit' where id=t.sub('N','A3');
update public.submissions set result_items=result_items-39 where id=t.sub('P','A3');
set local role anon;
do $$ begin
  assert t.err('N','A3',t.picks(3,6))='TESLIM_YOK';
  assert t.err('P','A3',t.picks(3,6))='TESLIM_YOK';
  assert t.rows(t.play('M','A3',t.picks(3,0)))='M/1/6/true';
end $$;
rollback;
begin;
update public.submissions set answers=jsonb_set(answers,'{q1}','999'),result_items=jsonb_set(result_items,'{0,given}','999')
  where id=t.sub('N','A3');
update public.submissions set result_items=jsonb_set(result_items,'{1,id}','"q1"') where id=t.sub('P','A3');
set local role anon;
do $$ begin
  assert t.err('N','A3',t.picks(3,6))='TESLIM_YOK';
  assert t.err('P','A3',t.picks(3,6))='TESLIM_YOK';
  assert t.rows(t.play('M','A3',t.picks(3,0)))='M/1/6/true';
end $$;
rollback;
begin;
delete from public.submissions where id=t.sub('N','A3');
delete from public.students where id=t.id('P');
delete from public.assignments where id=t.id('A4');
do $$ begin assert (select count(*) from odev_private.star_scores)=3; end $$;
set local role anon;
do $$ begin
  assert t.err('N','A3',t.picks(3,6))='TESLIM_YOK';
  assert t.rows(t.play('M','A3',t.picks(3,0)))='M/1/6/true';
end $$;
rollback;

-- Öğretmen, aynı satırda 40 soruluk farklı bir çalışmayı hedef paketle değiştiriyor.
begin;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
set local role authenticated;
update public.assignments a set questions=b.questions from public.assignments b
  where (a.title,b.title) in (('TEXT3','A3'),('OPTION4','A4'));
reset role;
set local role anon;
do $$ begin
  assert t.err('U','TEXT3',t.picks(3,6))='TESLIM_YOK', 'Eski soru metniyle yapılmış teslim oyuna girdi';
  assert t.err('F','OPTION4',t.picks(4,6))='TESLIM_YOK', 'Eski şıklarla yapılmış teslim oyuna girdi';
end $$;
reset role;
-- Artık geçersiz bir teslimin eski skor satırı bile sıralamayı etkilemesin.
insert into odev_private.star_scores values(t.sub('U','TEXT3'),6);
set local role anon;
do $$ begin
  perform public.submit_assignment('t-M',t.id('TEXT3'),(select answers from t.bank where grade=3));
  assert t.rows(t.play('M','TEXT3',t.picks(3,4)))='M/1/4/true';
end $$;
reset role;
do $$ begin
  assert (select count(*) from odev_private.star_origins where not matched)=2;
end $$;
delete from public.assignments where id=t.id('TEXT3');
do $$ begin
  assert not exists (select from odev_private.star_origins where assignment_id=t.id('TEXT3'));
end $$;
rollback;

-- Aynı açık sorular için yalnız açıklama veya anahtar düzenlenebilir. İlgisiz bir ödev değişebilir.
begin;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
set local role authenticated;
update public.assignments set questions=jsonb_set(questions,'{0,explanation}','"Düzenlendi"') where title='ALT3';
update public.assignments set questions=jsonb_set(questions,'{2,answer}','1') where title='ALT3';
update public.assignments set questions=jsonb_set(questions,'{0,text}','"Başka bir soru"') where title='TEXT3';
reset role;
do $$ begin assert not exists (select from odev_private.star_origins); end $$;
-- Hedef → farklı metin → farklı şık → hedef. Yalnız özgün paketi teslim etmiş olan M hakkını korur.
set local role authenticated;
update public.assignments set questions=jsonb_set(questions,'{0,text}','"Farklı"') where title='ALT3';
set local role anon;
do $$ begin
  assert t.err('M','ALT3',t.picks(3,6))='OYUN_YOK';
  perform public.submit_assignment('t-U',t.id('ALT3'),(select answers from t.bank where grade=3));
end $$;
set local role authenticated;
update public.assignments set questions=jsonb_set(questions,'{2,options,0}','"Farklı"') where title='ALT3';
update public.assignments a set questions=b.questions from public.assignments b where a.title='ALT3' and b.title='A3';
set local role anon;
do $$ begin
  assert t.err('U','ALT3',t.picks(3,6))='TESLIM_YOK';
  assert t.rows(t.play('M','ALT3',t.picks(3,0)))='M/1/2/true';
  perform public.submit_assignment('t-N',t.id('ALT3'),(select answers from t.bank where grade=3));
  assert t.rows(t.play('N','ALT3',t.picks(3,3)))='N/1/3/true M/2/2/false';
end $$;
reset role;
do $$ begin
  assert (select count(*) from odev_private.star_origins)=2;
  assert (select count(*) from odev_private.star_origins where matched)=1;
end $$;
rollback;
