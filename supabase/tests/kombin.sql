begin;

insert into auth.users values ('00000000-0000-0000-0000-000000000002');

insert into public.classes (id, name, code, teacher_id) values
  ('01000000-0000-0000-0000-000000000001', 'Kombin sınıfı', 'KOMBIN1', '00000000-0000-0000-0000-000000000001'),
  ('01000000-0000-0000-0000-000000000002', 'Komşu sınıf', 'KOMBIN2', '00000000-0000-0000-0000-000000000002');

insert into public.students (class_id, display_name, animal, grade, pin, equipped, stars_bonus)
select c.id, v.name, 'cat', 3, v.pin, '{"hair":"hair_short"}', v.stars
from (values ('KOMBIN1','Ada','1234',100), ('KOMBIN1','Bora','1234',10),
  ('KOMBIN1','Cem','1234',0), ('KOMBIN1','Yeni',null,0), ('KOMBIN2','Deniz','1234',0)) v(code,name,pin,stars)
join public.classes c on c.code = v.code;

insert into public.student_sessions (token, student_id)
select 'k_' || display_name, id from public.students
where class_id in ('01000000-0000-0000-0000-000000000001', '01000000-0000-0000-0000-000000000002')
  and pin is not null;
insert into public.student_sessions (token, student_id, created_at, expires_at)
select 'k_eski', student_id, now() - interval '1 hour', now() - interval '1 minute'
from public.student_sessions where token = 'k_Ada';

update public.shop_items set name = 'Gökyüzü Manzarası' where id = 'bg_sky';
update public.shop_items set name = 'Kırmızı Şapka' where id = 'hat_cap_red';

create function pg_temp.ogrenci(p_token text) returns uuid
language sql stable security definer set search_path = pg_catalog as $$
  select id from public.students where display_name = p_token
    and class_id in ('01000000-0000-0000-0000-000000000001', '01000000-0000-0000-0000-000000000002');
$$;

create function pg_temp.hata(p_sql text, p_hata text, p_on_ek boolean default false) returns void
language plpgsql set search_path = pg_catalog as $$
begin
  execute p_sql;
  raise exception 'Başarısız olmalıydı: %', p_sql;
exception when others then
  if (p_on_ek and not starts_with(sqlerrm, p_hata)) or (not p_on_ek and sqlerrm <> p_hata) then
    raise exception 'Beklenen %, gelen % (%)', p_hata, sqlerrm, p_sql;
  end if;
end;
$$;

create temp table onceki_hesaplar as
select id, equipped, odev_private.balance(id) as stars,
  (select count(*) from public.purchases where student_id = s.id) as purchases
from public.students s
where class_id in ('01000000-0000-0000-0000-000000000001', '01000000-0000-0000-0000-000000000002');

do $$
declare
  f regprocedure := 'public.student_send_outfit(text,uuid,uuid,jsonb)';
begin
  assert (select prosecdef and proconfig = array['search_path=pg_catalog'] from pg_proc where oid = f);
  assert has_function_privilege('anon', f, 'execute');
  assert not has_function_privilege('authenticated', f, 'execute');
  assert not has_function_privilege('disarida', f, 'execute');
  assert not has_table_privilege('anon', 'odev_private.classmate_messages', 'select,insert,update,delete');
  assert not has_table_privilege('authenticated', 'odev_private.classmate_messages', 'select,insert,update,delete');
  assert (select price > 0 from public.shop_items where id = 'hat_cap_red');
  assert not exists (select from public.purchases where student_id = pg_temp.ogrenci('Ada') and item_id = 'hat_cap_red');
end;
$$;

set role anon;
do $$
declare
  ada uuid := pg_temp.ogrenci('Ada');
  bora uuid := pg_temp.ogrenci('Bora');
  cem uuid := pg_temp.ogrenci('Cem');
  kombin jsonb := '{"hat":"hat_cap_red","bg":"bg_sky"}';
  ilk_id uuid := '02000000-0000-0000-0000-000000000001';
  duz_id uuid := '02000000-0000-0000-0000-000000000002';
  ilk jsonb;
  tekrar jsonb;
  gelen jsonb;
  yanit jsonb;
  bozuk jsonb;
  hedef text;
  token text;
  konusma jsonb;
begin
  ilk := public.student_send_outfit('k_Ada', bora, ilk_id, kombin);
  assert ilk->'outfit' = kombin and ilk->>'status' = 'sent' and ilk->'note' = 'null';
  assert ilk->>'text' = 'Kombin: Gökyüzü Manzarası, Kırmızı Şapka';
  assert (ilk->>'mine')::boolean and not (ilk->>'unread')::boolean;

  tekrar := public.student_send_outfit('k_Ada', bora, ilk_id, '{"bg":"bg_sky","hat":"hat_cap_red"}');
  assert tekrar - 'wait_ms' = ilk - 'wait_ms', 'Aynı istemci kimliği tek karttır';
  assert public.student_messages('k_Ada', bora) = jsonb_build_array(ilk - 'wait_ms' - 'wait_message_id');

  if to_regprocedure('public.student_messages_with_wait(text,uuid)') is not null then
    assert (ilk->>'wait_ms')::integer between 1 and 2000;
    perform pg_temp.hata(format('select public.student_send_message(%L,%L,gen_random_uuid(),null,%L)',
      'k_Ada', bora, 'Karttan sonra düz metin'), 'MESAJ_BEKLE:', true);
    perform pg_temp.hata(format('select public.student_send_outfit(%L,%L,gen_random_uuid(),%L)',
      'k_Ada', bora, '{"hat":"hat_crown"}'), 'MESAJ_BEKLE:', true);
    konusma := public.student_messages_with_wait('k_Ada', bora);
    assert konusma->'messages' = jsonb_build_array(ilk - 'wait_ms' - 'wait_message_id');
    assert ilk->>'wait_message_id' = ilk->>'id' and konusma->>'wait_message_id' = ilk->>'id';
    assert (konusma->>'wait_ms')::integer > 0;
  else
    assert not ilk ? 'wait_ms';
  end if;

  foreach bozuk in array array[
    null::jsonb, 'null', 'false', '[]', '{}', '5', '"hat_cap_red"',
    '{"hat":false}', '{"hat":1}', '{"hat":null}', '{"hat":[]}', '{"hat":{}}',
    '{"hat":""}', '{"hat":"bilinmeyen"}', '{"hat":"bg_sky"}', '{"yanlis":"hat_cap_red"}',
    '{"hat":"hat_cap_red","yanlis":"hat_cap_red"}'
  ] loop
    perform pg_temp.hata(format('select public.student_send_outfit(%L,%L,gen_random_uuid(),%L)',
      'k_Ada', bora, bozuk), 'KOMBIN_GECERSIZ');
  end loop;

  foreach token in array array[null::text,'','k_yok','k_eski'] loop
    perform pg_temp.hata(format('select public.student_send_outfit(%L,%L,gen_random_uuid(),%L)',
      token, bora, kombin), 'OTURUM_YOK');
  end loop;
  foreach hedef in array array['Ada','Deniz','yok'] loop
    perform pg_temp.hata(format('select public.student_send_outfit(%L,%L,gen_random_uuid(),%L)',
      'k_Ada', pg_temp.ogrenci(hedef), kombin), 'ARKADAS_YOK');
  end loop;
  perform pg_temp.hata(format('select public.student_send_outfit(%L,%L,gen_random_uuid(),%L)',
    'k_Ada', pg_temp.ogrenci('Yeni'), kombin), 'ARKADAS_HAZIR_DEGIL');
  perform pg_temp.hata(format('select public.student_send_outfit(%L,%L,null,%L)',
    'k_Ada', bora, kombin), 'MESAJ_GECERSIZ');
  perform pg_temp.hata(format('select public.student_send_outfit(%L,%L,%L,%L)',
    'k_Ada', bora, ilk_id, '{"hat":"hat_crown"}'), 'MESAJ_GECERSIZ');
  perform pg_temp.hata(format('select public.student_send_outfit(%L,%L,%L,%L)',
    'k_Ada', cem, ilk_id, kombin), 'MESAJ_GECERSIZ');

  assert public.student_messages('k_Cem', ada) = '[]' and public.student_messages('k_Cem', bora) = '[]';
  assert public.student_message_counts('k_Bora') = jsonb_build_object(ada, 1);
  gelen := public.student_messages('k_Bora', ada)->0;
  assert gelen->'outfit' = kombin and (gelen->>'unread')::boolean and not (gelen->>'mine')::boolean;

  perform public.student_read_messages('k_Cem', ada, array[(ilk->>'id')::uuid]);
  perform public.student_read_messages('k_Ada', bora, array[(ilk->>'id')::uuid]);
  assert public.student_message_counts('k_Bora') = jsonb_build_object(ada, 1);
  perform public.student_read_messages('k_Bora', ada, array[(ilk->>'id')::uuid]);
  assert public.student_message_counts('k_Bora') = '{}';

  yanit := public.student_send_outfit('k_Bora', ada, ilk_id, '{"hat":"hat_crown"}');
  assert yanit->'outfit' = '{"hat":"hat_crown"}' and public.student_message_counts('k_Ada') = jsonb_build_object(bora, 1);

  perform public.student_send_message('k_Ada', cem, duz_id, null, ilk->>'text');
  assert not (public.student_messages('k_Cem', ada)->0 ? 'outfit');
  perform pg_temp.hata(format('select public.student_send_outfit(%L,%L,%L,%L)',
    'k_Ada', cem, duz_id, kombin), 'MESAJ_GECERSIZ');
  assert not (public.student_messages('k_Cem', ada)->0 ? 'outfit');
  if to_regprocedure('public.student_messages_with_wait(text,uuid)') is not null then
    assert (public.student_messages_with_wait('k_Ada', bora)->>'wait_ms')::integer = 0;
    perform pg_temp.hata(format('select public.student_send_outfit(%L,%L,gen_random_uuid(),%L)',
      'k_Ada', cem, kombin), 'MESAJ_BEKLE:', true);
  end if;
end;
$$;
reset role;

update public.shop_items set name = 'Yeni katalog adı' where id = 'hat_cap_red';

set role anon;
do $$
declare
  m jsonb := public.student_send_outfit('k_Ada', pg_temp.ogrenci('Bora'),
    '02000000-0000-0000-0000-000000000001', '{"hat":"hat_cap_red","bg":"bg_sky"}');
begin
  assert m->>'text' = 'Kombin: Gökyüzü Manzarası, Kırmızı Şapka';
  assert m - 'wait_ms' - 'wait_message_id' = public.student_messages('k_Ada', pg_temp.ogrenci('Bora'))->0;
end;
$$;
reset role;

set role authenticated;
do $$
declare
  ilk_sinif uuid := '01000000-0000-0000-0000-000000000001';
  gorunen jsonb;
begin
  perform pg_temp.hata($q$select public.student_send_outfit(null,null,null,null)$q$,
    'permission denied for function student_send_outfit');
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
  perform pg_temp.hata(format('select public.teacher_activity(%L)', ilk_sinif), 'YETKISIZ');
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
  gorunen := public.teacher_activity(ilk_sinif, pg_temp.ogrenci('Ada'), pg_temp.ogrenci('Bora'));
  assert jsonb_array_length(gorunen) = 3;
  assert exists (select from jsonb_array_elements(gorunen) e where e->>'kind' = 'message_sent'
    and e->>'student_name' = 'Ada' and e->>'peer_name' = 'Bora'
    and e->>'text' = 'Kombin: Gökyüzü Manzarası, Kırmızı Şapka' and e->>'read_at' is not null);
end;
$$;
reset role;

do $$
begin
  assert (select count(*) = 3 from odev_private.classmate_messages
    where sender_id in (pg_temp.ogrenci('Ada'), pg_temp.ogrenci('Bora')));
  assert (select count(*) = 2 and bool_and(expires_at - created_at = interval '720 hours')
    from odev_private.classmate_messages where outfit is not null);
  assert not exists (
    select from onceki_hesaplar a join public.students s on s.id = a.id
    where a.equipped is distinct from s.equipped or a.stars is distinct from odev_private.balance(s.id)
      or a.purchases <> (select count(*) from public.purchases where student_id = s.id)
  );
end;
$$;

-- Süresi dolan kart sohbetten ve okunmamış sayısından kalkar.
update odev_private.classmate_messages
set expires_at = clock_timestamp() - interval '1 second'
where sender_id = pg_temp.ogrenci('Bora') and outfit is not null;
set role anon;
do $$
begin
  assert jsonb_array_length(public.student_messages('k_Ada', pg_temp.ogrenci('Bora'))) = 1;
  assert public.student_message_counts('k_Ada') = '{}';
  perform pg_temp.hata(format('select public.student_send_outfit(%L,%L,%L,%L)', 'k_Bora', pg_temp.ogrenci('Ada'),
    '02000000-0000-0000-0000-000000000001', '{"hat":"hat_crown"}'), 'MESAJ_GECERSIZ');
end;
$$;
reset role;
select odev_private.purge_messages();
do $$ begin
  assert not exists (select from odev_private.classmate_messages where sender_id = pg_temp.ogrenci('Bora'));
end $$;

-- 0040 öncesindeki gönderen sınırında kart ve düz metin aynı kotayı kullanır.
set role anon;
do $$
declare
  ada uuid := pg_temp.ogrenci('Ada');
  bora uuid := pg_temp.ogrenci('Bora');
  kombin jsonb := '{"hat":"hat_crown"}';
begin
  if to_regprocedure('public.student_messages_with_wait(text,uuid)') is null then
    for i in 1..4 loop
      perform public.student_send_message('k_Cem', ada, gen_random_uuid(), null, 'Düz mesaj ' || i);
    end loop;
    perform public.student_send_outfit('k_Cem', ada, gen_random_uuid(), kombin);
    perform pg_temp.hata(format('select public.student_send_outfit(%L,%L,gen_random_uuid(),%L)',
      'k_Cem', bora, kombin), 'MESAJ_HIZLI');
    perform pg_temp.hata(format('select public.student_send_message(%L,%L,gen_random_uuid(),null,%L)',
      'k_Cem', bora, 'Altıncı mesaj'), 'MESAJ_HIZLI');
  end if;
end;
$$;
reset role;

rollback;
