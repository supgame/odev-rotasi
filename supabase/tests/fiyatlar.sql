do $$
begin
  assert not exists (
    select from fiyat_gecisi b join public.students s on s.id = b.id
    where (s.equipped, s.stars_bonus, odev_private.balance(s.id)) is distinct from (b.equipped, b.stars_bonus, b.stars)
       or b.buy_count <> (select count(*) from odev_private.activity_events e where e.student_id = s.id and e.kind = 'buy')
  ), 'Geçiş bakiye, bonus, görünüm veya alışveriş geçmişini değiştirdi';
  assert not exists (
    select from eski_alimlar b left join public.purchases p using (student_id, item_id)
    where (p.created_at, p.price_paid) is distinct from (b.created_at, b.price)
  ), 'Eski alımlar eksik veya eski kesintiler korunmadı';
  assert (select price_paid from public.purchases p join public.students s on s.id = p.student_id
    where s.display_name = 'eski-takili' and p.item_id = 'hair_buzz') = 0, 'Takılı saçın ücretsiz sahipliği kayıp';
  assert not exists (select from public.purchases p join public.students s on s.id = p.student_id
    where s.display_name = 'eski-takili' and p.item_id = 'hair_fringe'), 'Yanlış yuvadan sahiplik verildi';
  assert not exists (select from public.shop_items where slot = 'hair' and price = 0), 'Ücretsiz saç kaldı';
  assert has_function_privilege('anon', 'public.buy_item(text,text,integer)', 'execute');
  assert has_function_privilege('anon', 'public.buy_item(text,text)', 'execute');
  assert not has_function_privilege('authenticated', 'public.buy_item(text,text,integer)', 'execute');
  assert not has_function_privilege('disarida', 'public.buy_item(text,text)', 'execute');
  assert not has_function_privilege('anon', 'odev_private.snapshot_purchase_price()', 'execute');
  begin
    insert into public.purchases (student_id, item_id)
    select id, 'hair_short' from public.students where display_name = 'yeni';
    raise exception 'Geçişi bekleyen eski gövde yeni fiyatı ödememeliydi';
  exception when raise_exception then
    if sqlerrm <> 'FIYAT_DEGISTI' then raise; end if;
  end;
  assert not has_table_privilege('anon', 'public.purchases', 'INSERT');
end;
$$;

set role anon;
do $$
declare
  v_fiyat integer := (select price from public.shop_items where id = 'hair_short');
  v_sonuc jsonb;
begin
  assert (public.buy_item('eski-alim', 'hair_short')->>'stars')::integer = 200 -
    (select price from public.shop_items where id = 'hat_tophat');
  assert public.student_home('eski-takili')->'owned' ? 'hair_buzz';
  perform public.equip_item('eski-takili', 'hair', null);
  perform public.equip_item('eski-takili', 'hair', 'hair_buzz');
  assert public.student_home('eski-takili')->'me'->'equipped'->>'hair' = 'hair_buzz';

  begin
    perform public.buy_item('yeni', 'hair_short');
    raise exception 'Eski istemciden yeni fiyata satın alma gerçekleşti';
  exception when raise_exception then
    if sqlerrm <> 'FIYAT_DEGISTI' then raise; end if;
  end;
  begin
    perform public.buy_item('yeni', 'hair_short', 0);
    raise exception 'Eski fiyatla satın alma gerçekleşti';
  exception when raise_exception then
    if sqlerrm <> 'FIYAT_DEGISTI' then raise; end if;
  end;
  begin
    perform public.buy_item('yeni', 'hair_short', null);
    raise exception 'Fiyat onayı olmadan satın alma gerçekleşti';
  exception when raise_exception then
    if sqlerrm <> 'FIYAT_DEGISTI' then raise; end if;
  end;
  begin
    perform public.buy_item('yildiz-yok', 'hair_short', v_fiyat);
    raise exception 'Bakiye olmadan satın alma gerçekleşti';
  exception when raise_exception then
    if sqlerrm <> 'YETERSIZ_YILDIZ' then raise; end if;
  end;
  assert not (public.student_home('yildiz-yok')->'owned' ? 'hair_short');
  assert (public.student_home('yeni')->'me'->>'stars')::integer = 150;

  v_sonuc := public.buy_item('yeni', 'hair_short', v_fiyat);
  assert (v_sonuc->>'stars')::integer = 150 - v_fiyat;
  assert v_sonuc->'owned' ? 'hair_short';
  assert public.buy_item('yeni', 'hair_short', 0) = v_sonuc, 'Eski onayla yinelenen istek aynı sonucu vermedi';
  assert public.buy_item('yeni', 'hair_short') = v_sonuc, 'Eski istemciden yinelenen istek aynı sonucu vermedi';
  assert (public.buy_item('yeni', 'clothes_jersey_vlahovic')->>'stars')::integer = 150 - v_fiyat - 35,
    'Değişmemiş ürün eski RPC üzerinden alınamadı';
end;
$$;
reset role;

insert into public.purchases (student_id, item_id, price_paid)
select id, 'hat_tophat', 0 from public.students where display_name = 'dogrudan';
update public.shop_items set price = price + 5 where id in ('hat_tophat', 'clothes_jersey_vlahovic');

do $$
begin
  assert (select p.price_paid from public.purchases p join public.students s on s.id = p.student_id
    where s.display_name = 'dogrudan' and p.item_id = 'hat_tophat') = 35,
    'Doğrudan eklenen satın alma güncel katalog fiyatını almadı';
  assert (select odev_private.balance(id) from public.students where display_name = 'dogrudan') = 75,
    'Sonraki katalog değişikliği önceki yıldız kesintisini etkiledi';
  assert (select count(*) from odev_private.activity_events e join public.students s on s.id = e.student_id
    where s.display_name = 'yeni' and e.kind = 'buy') = 2, 'Alımların etkinlik kaydı eksik veya yinelendi';
end;
$$;

set role anon;
do $$
begin
  begin
    perform public.buy_item('dogrudan', 'clothes_jersey_vlahovic');
    raise exception 'Fiyatı sonra değişen üründe eski istemciden yıldız kesildi';
  exception when raise_exception then
    if sqlerrm <> 'FIYAT_DEGISTI' then raise; end if;
  end;
  assert (public.buy_item('dogrudan', 'clothes_jersey_vlahovic', 40)->>'stars')::integer = 35;
end;
$$;
reset role;
