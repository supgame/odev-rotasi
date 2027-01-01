-- Yalnız 0057'den yükseltme sınaması. A ve B iki ayrı öğretmen şubesidir.
insert into public.students(class_id,display_name,grade,gender,animal,stars_bonus)
  select c.id,n,4,'kiz','cat',7
    from (values ('A','C1'),('A','C2'),('A','C3'),('A','C4'),('A','C5'),
                 ('B','B1'),('B','B2'),('B','B3')) t(code,n) join public.classes c using(code);
insert into odev_private.test_profiles(student_id,pin_hash)
  select id,'$2a$'||repeat('b',56) from public.students where display_name='C5';
insert into odev_private.multiplication_runs(student_id,class_id,started_at,questions,answers,correct,seconds)
  select s.id,s.class_id,now()-interval '10 minutes',q,
         case when sec is null then q-19 else q end,points,sec
    from (values ('C1',20,40),('C2',20,40),('C3',19,null::int),('C4',18,10),('C5',20,1),
                 ('B1',19,10),('B2',19,11),('B3',19,12)) v(n,points,sec)
    join public.students s on s.display_name=n
    cross join (select jsonb_agg(i) q from generate_series(1,20) i) t;
-- Başlangıç korunmalı, geçiş hiçbir değişiklik yapmadan durmalı.
set role anon;
do $$ begin
  assert public.multiplication_race('t-K','start','[]')->>'state'='playing';
end $$;
reset role;
-- Eski buz ödülü halihazırda öğrenci bakiyesindedir.
insert into odev_private.ice_events(assignment_id,class_id,grade,closes_at)
  select gen_random_uuid(),id,4,now()-interval '1 day' from public.classes where code='A';
insert into odev_private.ice_entries(assignment_id,student_id,best_score)
  select assignment_id,s.id,6 from public.students s join odev_private.ice_events e using(class_id)
    where s.display_name='C1';
do $$ begin
  assert (select odev_private.balance(id)=13 from public.students where display_name='C1');
end $$;
