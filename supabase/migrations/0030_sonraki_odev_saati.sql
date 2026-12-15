-- 0030: Sıradaki ortak ödevin yalnız açılış saati. Başlık, kimlik ve sorular açılana kadar gizli kalır.
begin;

create or replace function public.next_assignment_open(p_token text)
returns timestamptz language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_student_id uuid := odev_private.session_student(p_token);
begin
  return (
    select min(a.opens_at)
    from public.assignments a
    join public.students s on s.class_id = a.class_id and s.grade = a.grade
    where s.id = v_student_id and a.opens_at > statement_timestamp()
  );
end;
$$;

revoke all on function public.next_assignment_open(text) from public, anon, authenticated;
grant execute on function public.next_assignment_open(text) to anon;

commit;
