-- Ametista Conversões — nicho do cliente sem lista fixa no banco.
--
-- Como usar: `npx supabase db query --remote --yes -f`. Seguro rodar de novo.
-- `clients.segment` (o "Nicho" na tela) deixa de ter CHECK com a lista de
-- saúde: a lista e o vocabulário de cada nicho ficam em
-- supabase/functions/_shared/niche.ts, então um nicho novo não precisa de
-- migration. Nenhum dado muda.
alter table public.clients drop constraint if exists clients_segment_check;
alter table public.clients add constraint clients_segment_format check (segment is null or segment ~ '^[a-z0-9_]{2,40}$');
comment on column public.clients.segment is 'Nicho do cliente (código de NICHES em supabase/functions/_shared/niche.ts).';
