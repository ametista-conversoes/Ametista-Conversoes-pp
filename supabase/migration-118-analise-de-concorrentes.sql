-- Ametista Conversões — Análise de concorrentes (Partes 1 a 4): tabelas.
--
-- Como usar: `npx supabase db query --remote --yes -f`. Seguro rodar de novo.
-- Só ADICIONA (nenhum dado existente muda).
--
-- Tudo aqui é dado de trabalho do gestor: RLS só admin/gestor em todas as
-- tabelas e no bucket de prints. O cliente NÃO lê nenhuma delas — ele vê só
-- a conclusão publicada, copiada para a Análise do Gestor (estratégica
-- mensal), com os concorrentes anônimos.
--
-- 1. competitors — 3 a 5 concorrentes ativos por cliente (máximo 5 ativos
--    garantido aqui; o mínimo de 3 é aviso na tela).
-- 2. competitor_analyses — uma por cliente e mês de referência, rascunho ou
--    publicada; melhor concorrente do mês; conclusão (alertas, oportunidades,
--    3 ações com responsável e como medir).
-- 3. competitor_analysis_entries — os 13 campos de cada concorrente no mês
--    (competitor_id) e os campos manuais do cliente (competitor_id nulo). Ao
--    publicar, os valores automáticos do cliente são gravados na linha do
--    cliente (fica o retrato do mês).
-- 4. competitor_prints + bucket privado `competitor-prints` — prints de
--    anúncios e páginas, com data. Caminho: {client_id}/{analysis_id}/arquivo.

-- ------------------------------------------------ 1. concorrentes
create table if not exists public.competitors (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null,
  instagram text,
  facebook_url text,
  site_url text,
  maps_url text,
  reason text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists competitors_client_idx on public.competitors (client_id);

drop trigger if exists set_updated_at on public.competitors;
create trigger set_updated_at before update on public.competitors
  for each row execute procedure public.set_updated_at();

create or replace function public.competitors_max_active()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.active and (
    select count(*) from public.competitors
     where client_id = new.client_id and active and id <> new.id
  ) >= 5 then
    raise exception 'Máximo de 5 concorrentes ativos por cliente';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_competitors_max_active on public.competitors;
create trigger trg_competitors_max_active before insert or update of active, client_id on public.competitors
  for each row execute procedure public.competitors_max_active();

-- ------------------------------------------------ 2. análises mensais
create table if not exists public.competitor_analyses (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  reference_month date not null check (extract(day from reference_month) = 1),
  status text not null default 'rascunho' check (status in ('rascunho', 'publicada')),
  best_competitor_id uuid references public.competitors (id) on delete set null,
  alerts text,
  opportunities text,
  -- [{ "acao": "...", "responsavel": "...", "como_medir": "..." }] (até 3)
  actions jsonb not null default '[]',
  published_at timestamptz,
  manager_analysis_id uuid references public.manager_analyses (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, reference_month)
);

drop trigger if exists set_updated_at on public.competitor_analyses;
create trigger set_updated_at before update on public.competitor_analyses
  for each row execute procedure public.set_updated_at();

-- ------------------------------------------------ 3. dados do mês
create table if not exists public.competitor_analysis_entries (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.competitor_analyses (id) on delete cascade,
  -- nulo = linha do próprio cliente
  competitor_id uuid references public.competitors (id) on delete cascade,
  meta_active_ads integer check (meta_active_ads >= 0),
  google_advertises boolean,
  google_ads_count integer check (google_ads_count >= 0),
  formats text[] not null default '{}',
  new_ads_month integer check (new_ads_month >= 0),
  oldest_ad_days integer check (oldest_ad_days >= 0),
  main_offer text,
  ad_destination text check (ad_destination in ('site', 'whatsapp', 'formulario', 'outro')),
  maps_rating numeric check (maps_rating between 0 and 5),
  maps_reviews integer check (maps_reviews >= 0),
  responds_reviews boolean,
  instagram_followers integer check (instagram_followers >= 0),
  instagram_posts_month integer check (instagram_posts_month >= 0),
  page_speed_mobile integer check (page_speed_mobile between 0 and 100),
  whatsapp_response_minutes numeric check (whatsapp_response_minutes >= 0),
  auction_overlap_rate numeric check (auction_overlap_rate between 0 and 100),
  auction_impression_share numeric check (auction_impression_share between 0 and 100),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists competitor_analysis_entries_competitor_uq
  on public.competitor_analysis_entries (analysis_id, competitor_id) where competitor_id is not null;
create unique index if not exists competitor_analysis_entries_client_uq
  on public.competitor_analysis_entries (analysis_id) where competitor_id is null;

drop trigger if exists set_updated_at on public.competitor_analysis_entries;
create trigger set_updated_at before update on public.competitor_analysis_entries
  for each row execute procedure public.set_updated_at();

-- ------------------------------------------------ 4. prints
create table if not exists public.competitor_prints (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.competitor_analyses (id) on delete cascade,
  competitor_id uuid not null references public.competitors (id) on delete cascade,
  storage_path text not null,
  kind text not null check (kind in ('anuncio', 'pagina')),
  captured_on date not null default (now() at time zone 'America/Manaus')::date,
  created_at timestamptz not null default now()
);
create index if not exists competitor_prints_analysis_idx on public.competitor_prints (analysis_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('competitor-prints', 'competitor-prints', false, 10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "admin_gestor_full_competitor_prints_storage" on storage.objects;
create policy "admin_gestor_full_competitor_prints_storage" on storage.objects for all
  using (bucket_id = 'competitor-prints' and public.current_user_role() in ('admin', 'gestor'))
  with check (bucket_id = 'competitor-prints' and public.current_user_role() in ('admin', 'gestor'));

-- ------------------------------------------------ RLS (só admin/gestor)
alter table public.competitors enable row level security;
alter table public.competitor_analyses enable row level security;
alter table public.competitor_analysis_entries enable row level security;
alter table public.competitor_prints enable row level security;

drop policy if exists "admin_gestor_full_competitors" on public.competitors;
create policy "admin_gestor_full_competitors" on public.competitors for all
  using (public.current_user_role() in ('admin', 'gestor'))
  with check (public.current_user_role() in ('admin', 'gestor'));

drop policy if exists "admin_gestor_full_competitor_analyses" on public.competitor_analyses;
create policy "admin_gestor_full_competitor_analyses" on public.competitor_analyses for all
  using (public.current_user_role() in ('admin', 'gestor'))
  with check (public.current_user_role() in ('admin', 'gestor'));

drop policy if exists "admin_gestor_full_competitor_analysis_entries" on public.competitor_analysis_entries;
create policy "admin_gestor_full_competitor_analysis_entries" on public.competitor_analysis_entries for all
  using (public.current_user_role() in ('admin', 'gestor'))
  with check (public.current_user_role() in ('admin', 'gestor'));

drop policy if exists "admin_gestor_full_competitor_prints" on public.competitor_prints;
create policy "admin_gestor_full_competitor_prints" on public.competitor_prints for all
  using (public.current_user_role() in ('admin', 'gestor'))
  with check (public.current_user_role() in ('admin', 'gestor'));
