-- Ametista Conversões — Fase 64, Parte 2: modelo da C.A.S.S.I.E. configurável
-- por modo + log de uso (custo/tempo) de cada chamada.
--
-- Como usar: rode no SQL Editor do Supabase (ou `npx supabase db query
-- --linked -f`). Seguro rodar de novo (os valores iniciais só entram se a
-- linha ainda não existe — ajustes feitos depois não são sobrescritos).
--
-- 1. `cassie_model_config`: uma linha por uso (os 4 modos do chat +
--    Comunicação Persuasiva + rascunho da Análise do Gestor), com modelo,
--    nível de raciocínio e preço por 1M tokens (pra estimar o custo no
--    log). Nenhum nome de modelo fica escrito no código da função.
--    Valores iniciais conferidos em developers.openai.com/api/docs/pricing
--    em 01/12/2026 (o gpt-5-mini usado até aqui está marcado como
--    "Deprecated" pela OpenAI). Ajustar depois da bateria de testes (Parte 5).
-- 2. `cassie_usage_log`: uma linha por chamada à OpenAI (modo, modelo,
--    tokens, custo estimado, tempo). Só a agência lê; só a função grava.

-- ------------------------------------------------------------ 1. config
create table if not exists public.cassie_model_config (
  key text primary key check (key in ('assistente', 'analista', 'consultora', 'auditora', 'persuasive_copy', 'analysis_draft')),
  model text not null,
  reasoning_effort text check (reasoning_effort in ('none', 'low', 'medium', 'high', 'xhigh', 'max')),
  input_price_usd numeric not null check (input_price_usd >= 0),
  cached_input_price_usd numeric not null default 0 check (cached_input_price_usd >= 0),
  output_price_usd numeric not null check (output_price_usd >= 0),
  updated_at timestamptz not null default now()
);

comment on table public.cassie_model_config is
  'Modelo da OpenAI e nível de raciocínio por modo da C.A.S.S.I.E.; preços em US$ por 1M tokens (só pra estimar custo no cassie_usage_log).';

alter table public.cassie_model_config enable row level security;

drop policy if exists "leitura_cassie_model_config" on public.cassie_model_config;
create policy "leitura_cassie_model_config" on public.cassie_model_config for select
  using (public.current_user_role() in ('admin', 'gestor'));

drop policy if exists "admin_atualiza_cassie_model_config" on public.cassie_model_config;
create policy "admin_atualiza_cassie_model_config" on public.cassie_model_config for update
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop trigger if exists set_updated_at on public.cassie_model_config;
create trigger set_updated_at before update on public.cassie_model_config
  for each row execute procedure public.set_updated_at();

-- Assistente: o mais barato e rápido. Analista/Consultora: intermediário.
-- Auditora: intermediário com raciocínio alto (a Parte 5 compara com o mais
-- forte). Persuasiva e rascunho: intermediário (eram gpt-5-mini).
insert into public.cassie_model_config (key, model, reasoning_effort, input_price_usd, cached_input_price_usd, output_price_usd) values
  ('assistente',      'gpt-6-luna',    'low',    0.10, 0.01, 0.50),
  ('analista',        'gpt-6.1-terra', 'low',    1.00, 0.05, 5.00),
  ('consultora',      'gpt-6.1-terra', 'medium', 1.00, 0.05, 5.00),
  ('auditora',        'gpt-6.1-terra', 'high',   1.00, 0.05, 5.00),
  ('persuasive_copy', 'gpt-6.1-terra', 'low',    1.00, 0.05, 5.00),
  ('analysis_draft',  'gpt-6.1-terra', 'medium', 1.00, 0.05, 5.00)
on conflict (key) do nothing;

-- ------------------------------------------------------------- 2. log
create table if not exists public.cassie_usage_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  route text not null,
  mode text,
  client_id uuid references public.clients(id) on delete set null,
  user_id uuid,
  model text not null,
  reasoning_effort text,
  input_tokens integer,
  cached_input_tokens integer,
  output_tokens integer,
  reasoning_tokens integer,
  cost_usd numeric,
  duration_ms integer not null,
  ok boolean not null
);

create index if not exists cassie_usage_log_created_at_idx on public.cassie_usage_log (created_at desc);
create index if not exists cassie_usage_log_client_id_idx on public.cassie_usage_log (client_id);

alter table public.cassie_usage_log enable row level security;

drop policy if exists "leitura_cassie_usage_log" on public.cassie_usage_log;
create policy "leitura_cassie_usage_log" on public.cassie_usage_log for select
  using (public.current_user_role() in ('admin', 'gestor'));
-- Sem policy de insert/update/delete: só a função (service role) grava.
