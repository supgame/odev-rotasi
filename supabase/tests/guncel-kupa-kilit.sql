-- Üç ayrı bağlantı. Önce öğrenci kilidi, arkasında geçişin EXCLUSIVE talebi,
-- onun da arkasında oyun bitmeden ulaşan son yanıt. Kilidi oyun bitince bırak.
update odev_private.multiplication_runs set started_at=clock_timestamp()-interval '298 seconds'
  where student_id=(select id from public.students where display_name='K');
begin;
select id from public.students where display_name='K' for update;
\! touch "$PGHOST/kupa-locked"
do $$
declare
  until_ts timestamptz := (select started_at+interval '300 seconds' from odev_private.multiplication_runs
    where student_id=(select id from public.students where display_name='K'));
begin
  loop
    perform pg_stat_clear_snapshot();
    exit when exists (select from pg_stat_activity m join pg_stat_activity w on m.pid=any(pg_blocking_pids(w.pid))
      where m.application_name='kupa_install' and w.application_name='kupa_last_save'
        and pg_backend_pid()=any(pg_blocking_pids(m.pid)) and w.query_start<until_ts);
    if clock_timestamp()>=until_ts then raise exception 'İki çağrı süre dolmadan sıraya girmedi'; end if;
    perform pg_sleep(.01);
  end loop;
  perform pg_sleep(greatest(0,extract(epoch from until_ts-clock_timestamp()))+.05);
end $$;
commit;
