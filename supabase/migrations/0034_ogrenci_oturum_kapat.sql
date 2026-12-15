-- 0034: Çıkış, öğrencinin yalnız verilen oturum anahtarını iptal eder.
begin;

create or replace function public.student_logout(p_token text)
returns void language sql security definer set search_path = pg_catalog as $$
  delete from public.student_sessions where token = p_token;
$$;

revoke all on function public.student_logout(text) from public, anon, authenticated;
grant execute on function public.student_logout(text) to anon;

commit;
