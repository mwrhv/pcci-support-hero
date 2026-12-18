-- Only the service role can retrieve unclaimed overdue tickets.
create or replace function public.sla_pending_email_v2()
returns table(id uuid, code text, due_at timestamptz)
language sql stable security invoker set search_path = ''
as $$
 select t.id,t.code::text,t.due_at
 from public.tickets t
 where t.due_at < now()
 and t.status not in ('Resolved','Closed','Canceled')
 and not exists (select 1 from public.sla_email_deliveries d where d.ticket_id=t.id and d.due_at=t.due_at)
 order by t.due_at,t.id limit 20
$$;
revoke all on function public.sla_pending_email_v2() from public,anon,authenticated;
grant execute on function public.sla_pending_email_v2() to service_role;
