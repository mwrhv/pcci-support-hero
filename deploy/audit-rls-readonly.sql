begin transaction read only;
select n.nspname as schema_name,c.relname as table_name,c.relrowsecurity as rls_enabled,c.relforcerowsecurity as force_rls
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('public','storage') and c.relkind in ('r','p') order by 1,2;
select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_policies where schemaname in ('public','storage') order by 1,2,3;
select table_schema,table_name,grantee,privilege_type
from information_schema.table_privileges where table_schema in ('public','storage') and grantee in ('anon','authenticated','PUBLIC','service_role') order by 1,2,3,4;
select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) as args,p.prosecdef as security_definer,
has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by 2;
rollback;
