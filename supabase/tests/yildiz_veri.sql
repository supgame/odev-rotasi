-- scripts/pg-star-test.sh tarafından yeni, yerel veritabanında 0050 öncesi veya sonrasında çalıştırılır.
create table t.bank as
  select g::int grade,
    (select jsonb_agg(q || '{"answer":0,"explanation":"Örnek"}'::jsonb order by i)
      from jsonb_array_elements(items) with ordinality x(q,i)) questions,
    (select jsonb_object_agg(q->>'id',0) from jsonb_array_elements(items) q) answers, rounds->g game
  from t.raw, jsonb_each(bank) b(g,items);
insert into public.classes(name,code,teacher_id)
  select k, k, '00000000-0000-0000-0000-000000000001' from unnest(array['A','B']) k;
insert into public.students(class_id,display_name,animal,grade,stars_bonus,equipped,gender)
  select c.id,n,'cat',g,25,'{"pet":"pet_capybara","hidden":{"test":1},"hat":"unlisted"}','kiz'
  from (values ('A','M',3),('A','N',3),('A','P',3),('A','R',3),('A','U',3),('A','X',3),
               ('A','Y',3),('A','Z',3),('A','F',4),('B','B',3)) f(k,n,g)
  join public.classes c on c.code=k;
insert into public.student_sessions(token,student_id) select 't-'||display_name,id from public.students;
insert into public.student_sessions(token,student_id,created_at,expires_at)
  select 't-old',id,now()-interval '2 days',now()-interval '1 day' from public.students where display_name='M';

insert into public.assignments(class_id,grade,title,opens_at,closes_at,questions)
  select c.id,g,k,now()-interval '1 day',now()+interval '1 day',q from t.bank b
  cross join lateral (values
    ('A','A'||grade,grade,questions), ('B','B'||grade,grade,questions),
    ('A','FUT'||grade,grade,questions), ('A','END'||grade,grade,questions),
    ('A','ALT'||grade,grade,questions), ('A','OTHER'||grade,7-grade,questions),
    ('A','ID'||grade,grade,jsonb_set(questions,'{0,id}','"new"')),
    ('A','TEXT'||grade,grade,jsonb_set(questions,'{39,text}','"Farklı soru"')),
    ('A','OPTION'||grade,grade,jsonb_set(questions,'{24,options,1}','"Farklı şık"')),
    ('A','ORDER'||grade,grade,jsonb_set(jsonb_set(questions,'{0}',questions->1),'{1}',questions->0)),
    ('A','COUNT'||grade,grade,questions - 39),
    ('A','TYPE'||grade,grade,jsonb_set(questions,'{8}',
       questions->8 || '{"type":"tf","options":["Doğru","Yanlış"]}'::jsonb))
  ) f(cls,k,g,q) join public.classes c on c.code=cls;
update public.assignments set opens_at=now()+interval '1 hour' where title like 'FUT%';
update public.assignments set closes_at=now()-interval '1 hour' where title like 'END%';
insert into public.assignments(class_id,grade,title,opens_at,closes_at,questions)
  select c.id,3,k,now()-interval '1 day',now()+interval '1 day',
    (select jsonb_agg(q || '{"answer":0}'::jsonb order by i) from jsonb_array_elements(items) with ordinality x(q,i))
  from t.raw, jsonb_each(legacy) b(k,items), public.classes c where c.code='A';
create table t.ids as select title k,id from public.assignments union all select display_name,id from public.students;
create table t.legacy as select k,(select jsonb_object_agg(q->>'id',0) from jsonb_array_elements(items) q) answers
  from t.raw,jsonb_each(legacy) b(k,items);
grant select on t.ids,t.bank,t.legacy to anon;
create function t.id(n text) returns uuid language sql stable as $$ select id from t.ids where k=n $$;
create function t.sub(n text,k text) returns uuid language sql stable as $$
  select id from public.submissions where student_id=t.id(n) and assignment_id=t.id(k)
$$;
-- Gerçek teslim yolu. Her ödev cevabı sıfır, oyun anahtarı bundan bağımsız.
set role anon;
do $$ declare f record; begin
  for f in select * from t.legacy loop
    perform public.submit_assignment('t-M',t.id(f.k),f.answers);
    assert public.save_review_round('t-M',t.id(f.k),'[1,2,0,2,1,0]')#>>'{0,score}'='6';
  end loop;
  for f in select * from (values ('U','TEXT3',3),('F','OPTION4',4),('M','A3',3),('N','A3',3),('P','A3',3),('R','A3',3), ('M','ALT3',3),
    ('X','A3',3),('Y','A3',3),('Z','A3',3),('F','A4',4),('B','B3',3)) a(n,k,g) loop
    perform public.submit_assignment('t-'||f.n,t.id(f.k),(select answers from t.bank where grade=f.g));
  end loop;
end $$;
reset role;
-- Kâğıt, eksik yanıt, 40 anahtar olduğu hâlde soru ile eşleşmeyen teslim.
update public.submissions set source='kagit' where id=t.sub('X','A3');
update public.submissions set answers=answers-'q40' where id=t.sub('Y','A3');
update public.submissions set answers=(answers-'q40')||'{"yabanci":0}'::jsonb where id=t.sub('Z','A3');
create function t.picks(g int,n int) returns jsonb language sql stable as $$
  select jsonb_agg(case when i<=n then (q->>'answer')::int
    else ((q->>'answer')::int+1)%jsonb_array_length(q->'options') end order by i)
  from t.bank, jsonb_array_elements(game) with ordinality a(q,i) where grade=g
$$;
create function t.old_state() returns jsonb language sql stable as $$
  select jsonb_build_object(
    'rpc',(select jsonb_agg(jsonb_build_array(pg_get_functiondef(p.oid),p.proacl::text) order by p.oid)
           from pg_proc p where pronamespace in ('public'::regnamespace,'odev_private'::regnamespace)
           and prokind='f' and proname not in ('save_star_round','star_complete','star_package','star_record_origins')),
    'students',(select jsonb_agg(jsonb_build_array(s,odev_private.balance(s.id)) order by s.id) from public.students s),
    'assignments',(select jsonb_agg(a order by a.id) from public.assignments a),
    'submissions',(select jsonb_agg(b order by b.id) from public.submissions b),
    'review',(select jsonb_agg(r order by r.student_id,r.assignment_id) from odev_private.review_scores r)
  )
$$;
create table t.snapshot as select t.old_state() as data;
