-- Teste do lembrete mensal da Análise de concorrentes (Parte 5).
-- Roda tudo num bloco que termina com `raise exception 'TESTE_OK'`: o
-- Postgres desfaz tudo (nada fica gravado). Sucesso = erro "TESTE_OK";
-- qualquer outra mensagem é falha.
--   npx supabase db query --remote --yes -f supabase/tests/fase66-lembrete-concorrentes.sql
do $$
declare
  v_client uuid;
  v_ids uuid[];
begin
  insert into public.clients (name, plan, status, is_demo) values ('Teste lembrete concorrentes', 'dominacao', 'active', false) returning id into v_client;
  update public.manager_reminder_settings set enabled = true, day_of_month = 22 where kind = 'competitor_analysis';

  -- Dia errado: nada.
  select array_agg(id) into v_ids from public.detect_new_competitor_analysis_reminders('2031-03-21');
  if v_ids is not null and v_client = any(v_ids) then raise exception 'FALHA: disparou no dia 21'; end if;

  -- Dia configurado: dispara uma vez.
  select array_agg(id) into v_ids from public.detect_new_competitor_analysis_reminders('2031-03-22');
  if v_ids is null or not (v_client = any(v_ids)) then raise exception 'FALHA: não disparou no dia 22'; end if;

  -- Mesmo dia de novo (cron de 1 em 1 minuto): não duplica.
  select array_agg(id) into v_ids from public.detect_new_competitor_analysis_reminders('2031-03-22');
  if v_ids is not null and v_client = any(v_ids) then raise exception 'FALHA: duplicou no mesmo mês'; end if;

  -- Mês seguinte: dispara de novo.
  select array_agg(id) into v_ids from public.detect_new_competitor_analysis_reminders('2031-04-22');
  if v_ids is null or not (v_client = any(v_ids)) then raise exception 'FALHA: não disparou no mês seguinte'; end if;

  -- Dia 31 em mês de 30 dias: vale o último dia.
  update public.manager_reminder_settings set day_of_month = 31 where kind = 'competitor_analysis';
  select array_agg(id) into v_ids from public.detect_new_competitor_analysis_reminders('2031-06-30');
  if v_ids is null or not (v_client = any(v_ids)) then raise exception 'FALHA: dia 31 não caiu no dia 30 de junho'; end if;

  -- Desligado: nada.
  update public.manager_reminder_settings set enabled = false where kind = 'competitor_analysis';
  select array_agg(id) into v_ids from public.detect_new_competitor_analysis_reminders('2031-07-31');
  if v_ids is not null then raise exception 'FALHA: disparou desligado'; end if;

  -- Fora do Dominação ou demo: nunca.
  update public.manager_reminder_settings set enabled = true where kind = 'competitor_analysis';
  update public.clients set plan = 'escala' where id = v_client;
  select array_agg(id) into v_ids from public.detect_new_competitor_analysis_reminders('2031-08-31');
  if v_ids is not null and v_client = any(v_ids) then raise exception 'FALHA: disparou para cliente Escala'; end if;

  raise exception 'TESTE_OK';
end;
$$;
