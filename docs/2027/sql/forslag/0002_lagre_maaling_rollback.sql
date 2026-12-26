-- Rull tilbake edge-funksjonene FØR denne kjøres, ellers stopper mottaket av målinger.
begin;
drop function public.ministaut_save_scan(jsonb);
drop function public.ministaut_save_koteng_scan(jsonb);
commit;
