-- Rull tilbake ministaut-push-notify FØR denne kjøres. Varselabonnementene beholdes, ventende varsler forsvinner.
begin;
drop function public.ministaut_push_plan(text);
drop function public.ministaut_push_claim(int);
drop function public.ministaut_push_result(bigint, int);
drop table public.ministaut_push_outbox;
commit;
