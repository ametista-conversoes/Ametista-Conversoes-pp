-- Ametista Conversões — Análise de concorrentes (Parte 0): anúncios do
-- cliente por anúncio, e parcela de impressões do Google.
--
-- Como usar: `npx supabase db query --remote --yes -f`. Seguro rodar de novo.
-- Só ADICIONA (nenhum dado existente muda).
--
-- 1. client_ads — um registro por anúncio (Meta) ou anúncio/grupo de recursos
--    (Google), gravado pela sincronização diária só de clientes do plano
--    Dominação. Alimenta os campos automáticos do cliente na Análise de
--    concorrentes: anúncios ativos, formatos, anúncios novos no mês e anúncio
--    ativo mais antigo.
--    - started_at: no Meta, a data de criação do anúncio; no Google (a API
--      não informa), o dia em que o app viu o anúncio pela 1ª vez. Os que já
--      existiam na 1ª sincronização ficam com started_is_first_seen = true
--      ("no ar desde pelo menos dd/mm") e não contam como novos no mês.
--    - active: estava ativo na última sincronização; os que somem da
--      consulta de ativos viram active = false (o histórico fica).
--    Só admin/gestor leem (é dado de trabalho do gestor; o cliente vê só a
--    conclusão publicada na Análise do Gestor).
-- 2. campaign_performance_snapshots.search_impression_share — parcela de
--    impressões de Pesquisa do Google (0–100), por campanha e dia.

create table if not exists public.client_ads (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  connection_id uuid not null references public.digital_asset_connections (id) on delete cascade,
  channel text not null check (channel in ('meta_ads', 'google_ads')),
  external_ad_id text not null,
  external_campaign_id text,
  campaign_name text,
  ad_name text,
  format text not null check (format in ('video', 'carrossel', 'imagem', 'pesquisa', 'performance_max', 'outro')),
  active boolean not null default true,
  started_at date not null,
  started_is_first_seen boolean not null default false,
  first_seen_at date not null default (now() at time zone 'America/Manaus')::date,
  last_seen_at date not null default (now() at time zone 'America/Manaus')::date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (connection_id, external_ad_id)
);

create index if not exists client_ads_client_active_idx on public.client_ads (client_id, active);

drop trigger if exists set_updated_at on public.client_ads;
create trigger set_updated_at before update on public.client_ads
  for each row execute procedure public.set_updated_at();

alter table public.client_ads enable row level security;

drop policy if exists "admin_gestor_full_client_ads" on public.client_ads;
create policy "admin_gestor_full_client_ads" on public.client_ads for all
  using (public.current_user_role() in ('admin', 'gestor'))
  with check (public.current_user_role() in ('admin', 'gestor'));

alter table public.campaign_performance_snapshots
  add column if not exists search_impression_share numeric;
