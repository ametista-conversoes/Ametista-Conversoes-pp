-- Teste do lembrete da Revisão de atendimento (Fase 67, Parte 6). Termina
-- com `raise exception 'TESTE_OK'`, que desfaz tudo. Sucesso = "TESTE_OK".
--   npx supabase db query --remote --yes -f supabase/tests/fase67-lembrete-revisao.sql
do $$
declare
  v_client uuid;
  v_n integer;
begin
  insert into public.clients (name, plan, status, is_demo, contract_start_date)
  values ('Teste lembrete revisão', 'escala', 'active', false, '2031-01-10') returning id into v_client;
  update public.manager_reminder_settings set enabled = true, day_of_month = 20, second_day_of_month = 25, frequency = 'mensal' where kind = 'service_review';

  select count(*) into v_n from public.detect_new_service_review_reminders('2031-03-19') r where r.client_id = v_client;
  if v_n <> 0 then raise exception 'FALHA: disparou no dia 19'; end if;

  select count(*) into v_n from public.detect_new_service_review_reminders('2031-03-20') r where r.client_id = v_client and r.step = 'pedir';
  if v_n <> 1 then raise exception 'FALHA: não pediu as conversas no dia 20'; end if;
  select count(*) into v_n from public.detect_new_service_review_reminders('2031-03-20') r where r.client_id = v_client;
  if v_n <> 0 then raise exception 'FALHA: duplicou no dia 20'; end if;

  select count(*) into v_n from public.detect_new_service_review_reminders('2031-03-25') r where r.client_id = v_client and r.step = 'revisar';
  if v_n <> 1 then raise exception 'FALHA: não lembrou de revisar no dia 25'; end if;

  select count(*) into v_n from public.activity_checklist_items where client_id = v_client and category = 'Revisão de atendimento';
  if v_n <> 2 then raise exception 'FALHA: pendências em Atividades = %', v_n; end if;

  -- Mensal: mês seguinte de novo.
  select count(*) into v_n from public.detect_new_service_review_reminders('2031-04-20') r where r.client_id = v_client;
  if v_n <> 1 then raise exception 'FALHA: não repetiu no mês seguinte'; end if;

  -- Só no 1º mês: já lembrado, não repete.
  update public.manager_reminder_settings set frequency = 'primeiro_mes' where kind = 'service_review';
  select count(*) into v_n from public.detect_new_service_review_reminders('2031-05-20') r where r.client_id = v_client;
  if v_n <> 0 then raise exception 'FALHA: "só no 1º mês" repetiu'; end if;

  -- Validação e demo: nunca.
  update public.manager_reminder_settings set frequency = 'mensal' where kind = 'service_review';
  update public.clients set plan = 'validacao' where id = v_client;
  select count(*) into v_n from public.detect_new_service_review_reminders('2031-06-20') r where r.client_id = v_client;
  if v_n <> 0 then raise exception 'FALHA: disparou para Validação'; end if;

  -- Desligado: nada.
  update public.clients set plan = 'dominacao' where id = v_client;
  update public.manager_reminder_settings set enabled = false where kind = 'service_review';
  select count(*) into v_n from public.detect_new_service_review_reminders('2031-07-20');
  if v_n <> 0 then raise exception 'FALHA: disparou desligado'; end if;

  raise exception 'TESTE_OK';
end;
$$;
