-- Ametista Conversões — Fase 64, Parte 4: modelo avaliador da bateria de
-- testes da C.A.S.S.I.E. (`npm run eval:cassie`).
--
-- Como usar: rode no SQL Editor do Supabase (ou `npx supabase db query
-- --linked -f`). Seguro rodar de novo.
--
-- Nova linha 'eval_judge' em cassie_model_config: o modelo mais forte
-- disponível (gpt-6.2-astra, US$ 8 / 0,40 / 40 por 1M tokens, conferido em
-- developers.openai.com/api/docs/pricing em 01/12/2026). Raciocínio fica no
-- padrão do modelo (a página dele não lista os níveis aceitos).

alter table public.cassie_model_config drop constraint if exists cassie_model_config_key_check;
alter table public.cassie_model_config add constraint cassie_model_config_key_check
  check (key in ('assistente', 'analista', 'consultora', 'auditora', 'persuasive_copy', 'analysis_draft', 'eval_judge'));

insert into public.cassie_model_config (key, model, reasoning_effort, input_price_usd, cached_input_price_usd, output_price_usd)
values ('eval_judge', 'gpt-6.2-astra', null, 8.00, 0.40, 40.00)
on conflict (key) do nothing;
