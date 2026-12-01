-- Ametista Conversões — Fase 64, Parte 3: números do Analista calculados no
-- banco (a IA nunca calcula).
--
-- Como usar: rode no SQL Editor do Supabase (ou `npx supabase db query
-- --linked -f`). Seguro rodar de novo.
--
-- `cassie_monthly_kpis(cliente, meses)`: um registro por mês (o atual e os
-- N-1 anteriores) com os totais brutos — MESMAS fontes e o MESMO recorte de
-- datas de `generate_monthly_client_reports` (migration-106), que gera o
-- Histórico Mensal dos Relatórios: investimento/impressões/cliques/conversões
-- de `performance_snapshots`; leads = `form_responses` + `manual_leads`
-- criados no mês; vendas = `client_monthly_sales` (nulo se o cliente não
-- informou). As taxas (CTR, CPC, CPA, custo por lead, ROAS...) são
-- calculadas na função CASSIE a partir destes totais, com as fórmulas do
-- dashboard. Agregado no banco pra não esbarrar no limite de 1.000 linhas.

create or replace function public.cassie_monthly_kpis(p_client_id uuid, p_months integer default 6)
returns table (
  month date,
  spend numeric,
  impressions bigint,
  clicks bigint,
  conversions bigint,
  leads bigint,
  sales integer,
  average_ticket numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with months as (
    select (date_trunc('month', current_date) - make_interval(months => g))::date as m
    from generate_series(0, greatest(p_months, 1) - 1) g
  )
  select
    m.m,
    coalesce((select sum(s.spend) from public.performance_snapshots s
              where s.client_id = p_client_id and s.snapshot_date >= m.m and s.snapshot_date < (m.m + interval '1 month')), 0),
    coalesce((select sum(s.impressions) from public.performance_snapshots s
              where s.client_id = p_client_id and s.snapshot_date >= m.m and s.snapshot_date < (m.m + interval '1 month')), 0)::bigint,
    coalesce((select sum(s.clicks) from public.performance_snapshots s
              where s.client_id = p_client_id and s.snapshot_date >= m.m and s.snapshot_date < (m.m + interval '1 month')), 0)::bigint,
    coalesce((select sum(s.conversions) from public.performance_snapshots s
              where s.client_id = p_client_id and s.snapshot_date >= m.m and s.snapshot_date < (m.m + interval '1 month')), 0)::bigint,
    (select count(*) from public.form_responses f
      where f.client_id = p_client_id
        and coalesce(f.submitted_at, f.created_at) >= m.m and coalesce(f.submitted_at, f.created_at) < (m.m + interval '1 month'))
    + (select count(*) from public.manual_leads l
        where l.client_id = p_client_id and l.created_at >= m.m and l.created_at < (m.m + interval '1 month')),
    (select ms.sales from public.client_monthly_sales ms where ms.client_id = p_client_id and ms.month = m.m),
    (select c.average_ticket from public.clients c where c.id = p_client_id)
  from months m
  order by m.m desc;
$$;

revoke execute on function public.cassie_monthly_kpis(uuid, integer) from public, anon, authenticated;
grant execute on function public.cassie_monthly_kpis(uuid, integer) to service_role;
