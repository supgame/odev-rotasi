-- 0034 çalışırken eski mesaj durumlarını hazırla. 0035 sonrasında hesap_etkinligi.sql denetler.
insert into auth.users values ('00000000-0000-0000-0000-000000000002');
insert into public.classes (id, name, code, teacher_id) values
  ('10000000-0000-0000-0000-000000000001', 'Birinci', 'ETKINLIK', '00000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002', 'İkinci', 'BASKA', '00000000-0000-0000-0000-000000000002');
insert into public.students (id, class_id, display_name, animal, grade, pin, stars_bonus) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'A', 'cat', 3, '3728', 100),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'B', 'cat', 3, '8345', 0),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'C', 'cat', 3, null, 0),
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000002', 'D', 'cat', 3, '6591', 0),
  ('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', 'E', 'dog', 3, '1276', 0),
  ('20000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000001', 'F', 'cat', 3, '9876', 0);
insert into public.student_sessions (token, student_id, created_at, expires_at)
values ('old-local-session', '20000000-0000-0000-0000-000000000001', now() - interval '2 days', now() + interval '58 days');

insert into odev_private.classmate_messages
  (id, client_id, class_id, sender_id, recipient_id, body, status, created_at, delivered_at, read_at, expires_at)
select ('30000000-0000-0000-0000-00000000000' || scenario)::uuid, gen_random_uuid(),
  '10000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000001', ('20000000-0000-0000-0000-00000000000' || recipient)::uuid,
  body, status, now() - age,
  case when status = 'approved' then now() - age end,
  case when status = 'approved' then now() - age + interval '1 hour' end,
  now() - age + interval '30 days'
from (values
  (1, 2, 'Eski bekleyen', 'pending', interval '2 days'),
  (2, 2, 'Eski reddedilen', 'rejected', interval '2 days'),
  (3, 3, 'Alıcı henüz hazır değil', 'pending', interval '2 days'),
  (4, 4, 'Alıcı sınıf dışında', 'pending', interval '2 days'),
  (5, 2, 'Eski okundu', 'approved', interval '2 days'),
  (6, 2, 'Süresi dolmuş', 'pending', interval '31 days')
) old(scenario, recipient, body, status, age);

-- G başka bir sınıftan geliyor. O sınıftaki deneme ve satın alma yeni sınıfa taşınmamalı.
insert into public.students (id, class_id, display_name, animal, grade, pin)
values ('20000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-000000000002',
  'G', 'dog', 3, '2594');
insert into public.login_attempts (student_id, at) values
  ('20000000-0000-0000-0000-000000000001', now() - interval '1 day'),
  ('20000000-0000-0000-0000-000000000001', now() - interval '3 days'),
  ('20000000-0000-0000-0000-000000000007', now() - interval '2 days');
insert into public.purchases (student_id, item_id, created_at) values
  ('20000000-0000-0000-0000-000000000001', 'hat_tophat', now() - interval '1 day'),
  ('20000000-0000-0000-0000-000000000001', 'hat_dino', now() - interval '3 days'),
  ('20000000-0000-0000-0000-000000000007', 'hat_unicorn', now() - interval '2 days');
update public.students set class_id = '10000000-0000-0000-0000-000000000001'
where id = '20000000-0000-0000-0000-000000000007';
insert into public.student_sessions (token, student_id, created_at, expires_at)
values ('moved-local-session', '20000000-0000-0000-0000-000000000007',
  now() - interval '6 hours', now() - interval '6 hours' + interval '60 days');
