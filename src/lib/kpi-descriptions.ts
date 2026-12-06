// Textos exibidos no tooltip de "?" dos KpiCard (src/components/dashboard/KpiCard.tsx).
// Formato: nome/sigla, o que o indicador mostra, e a fórmula usada no app.

export const kpiDescriptions = {
  // ---------- Portal Cliente (Dashboard, Performance, Relatórios) ----------
  investimento:
    'Investimento = Valor aplicado em mídia paga no período\n\n' +
    'Quanto foi gasto em anúncios no Meta Ads e no Google Ads, sincronizado automaticamente.\n\n' +
    'Cálculo: soma do gasto diário do Meta + Google no período mostrado no topo da tela (mês civil, horário de Manaus).',

  receita:
    'Receita = Faturamento gerado no período\n\n' +
    'Quando as plataformas informam o valor de cada conversão (ex.: compras numa loja virtual), usamos esse valor. Senão, a receita é ESTIMADA: vendas do mês × Ticket médio da Central de Informações.\n\n' +
    'Cálculo: valor de conversão das plataformas, ou vendas × ticket médio ("estimada"). Sem vendas, aparece "—".',

  gastoTotal:
    'Gasto Total = Investimento em mídia + Mensalidade da agência\n\n' +
    'Tudo que o cliente gasta no período: o que foi investido em anúncios mais a mensalidade do plano.\n\n' +
    'Cálculo: Investimento + Mensalidade, no mesmo período.',

  lucro:
    'Resultado estimado = Receita menos Gasto Total\n\n' +
    'Estimativa do que sobrou depois de descontar da Receita o investimento em mídia e a mensalidade da agência. É uma estimativa: não considera impostos nem outros custos do seu negócio.\n\n' +
    'Cálculo: Receita − (Investimento + Mensalidade), no mesmo período. Sem receita, aparece "—".',

  roas:
    'ROAS = Retorno sobre Investimento em Anúncios (Return on Ad Spend)\n\n' +
    'Quanto voltou em receita para cada real investido em anúncios. Um ROAS de 4x significa que cada R$ 1 investido gerou R$ 4.\n\n' +
    'Cálculo: Receita ÷ Investimento, sempre do mesmo período. Sem receita, aparece "—".',

  cpa:
    'CPA = Custo por Venda (custo por paciente/cliente)\n\n' +
    'Quanto custou, em média, cada venda do período. Quanto menor, mais eficiente.\n\n' +
    'Cálculo: Investimento ÷ Vendas do período. Vendas = as informadas no card "Vendas do mês"; sem isso, os leads marcados como Venda.',

  custoPorConversao:
    'Custo por conversão = Custo de cada resultado reportado pelas plataformas\n\n' +
    'Diferente do CPA (custo por venda): aqui entram as conversões que o Meta e o Google atribuíram aos anúncios (ex.: formulário enviado, contato no WhatsApp).\n\n' +
    'Cálculo: Investimento ÷ Conversões (plataformas), no mesmo período.',

  conversoes:
    'Conversões (plataformas) = Resultados que o Meta e o Google atribuíram aos anúncios\n\n' +
    'Contagem das próprias plataformas (ex.: formulário enviado, contato iniciado, compra). Pode ser diferente do número de Leads registrados no app.\n\n' +
    'Cálculo: soma das conversões reportadas pelo Meta + Google no período.',

  ctrMedio:
    'CTR = Taxa de Cliques (Click-Through Rate)\n\n' +
    'Percentual de pessoas que clicaram no anúncio em relação a quantas o viram — indica o quão atrativo é o criativo.\n\n' +
    'Cálculo: cliques ÷ impressões, no período.',

  healthScoreMedio:
    'Health Score = Nota de saúde do cliente\n\n' +
    'Pontuação de 0 a 100 que resume o desempenho geral (performance, financeiro, entrega e relacionamento) — a mesma nota mostrada no Dashboard.\n\n' +
    'Cálculo: recalculada automaticamente todo dia a partir de metas, ROAS, tarefas, aprovações, reuniões, incidentes e alertas.',

  impressoes:
    'Impressões = Quantas vezes os anúncios foram exibidos\n\n' +
    'Total de vezes que os anúncios apareceram para alguém no Meta Ads e no Google Ads.\n\n' +
    'Cálculo: soma das impressões do período.',

  cliques:
    'Cliques = Quantas vezes os anúncios foram clicados\n\n' +
    'Total de cliques recebidos pelos anúncios no Meta Ads e no Google Ads.\n\n' +
    'Cálculo: soma dos cliques do período.',

  cpc:
    'CPC = Custo por Clique\n\n' +
    'Quanto custa, em média, cada clique recebido nos anúncios. Quanto menor, mais barato o tráfego.\n\n' +
    'Cálculo: Investimento ÷ Cliques, no mesmo período.',

  taxaConversao:
    'Taxa de Conversão = Percentual de cliques que viraram conversão\n\n' +
    'De cada clique recebido, quantos viraram uma conversão reportada pelas plataformas.\n\n' +
    'Cálculo: Conversões (plataformas) ÷ Cliques, no mesmo período.',

  leads:
    'Leads = Contatos recebidos no período\n\n' +
    'Leads registrados no app (formulário do site, Google Forms e leads manuais), contando só uma vez quem mandou o mesmo telefone ou e-mail no mês.\n\n' +
    'Cálculo: leads distintos com data dentro do período.',

  custoPorLead:
    'Custo por Lead (CPL) = Quanto custou, em média, cada lead recebido\n\n' +
    'Quanto menor, mais eficiente a captação.\n\n' +
    'Cálculo: Investimento ÷ Leads, no mesmo período.',

  vendas:
    'Vendas = Vendas fechadas no período\n\n' +
    'O número que você informa no card "Vendas do mês". Se não informar, usamos quantos leads do mês estão marcados como "Venda".\n\n' +
    'Cálculo: Vendas do mês informadas (ou leads com status Venda).',

  taxaLeadVenda:
    'Taxa Lead → Venda = Percentual de leads que viraram venda\n\n' +
    'De cada lead recebido no período, quantos fecharam negócio — mede o atendimento/comercial, não só a campanha.\n\n' +
    'Cálculo: Vendas ÷ Leads, no mesmo período.',

  // ---------- Portal Gestor (Dashboard Executivo) ----------
  mrrTotal:
    'MRR = Receita Recorrente Mensal (Monthly Recurring Revenue)\n\n' +
    'Quanto a agência fatura por mês com mensalidades de clientes ativos — a base de receita previsível do negócio.\n\n' +
    'Cálculo: soma da mensalidade do plano (Validação R$ 1.200, Escala R$ 2.200, Dominação R$ 3.500) dos clientes com status Ativo.',

  clientesAtivos:
    'Clientes Ativos = Clientes com contrato em vigor\n\n' +
    'Quantos clientes a agência está atendendo atualmente (não conta pausados, em onboarding ou encerrados).\n\n' +
    'Cálculo: contagem de clientes com status Ativo.',

  churnRate:
    'Churn Rate = Taxa de cancelamento\n\n' +
    'Percentual de clientes que encerraram o contrato em relação ao total já atendido. Quanto menor, melhor a retenção.\n\n' +
    'Cálculo: clientes com status Encerrado ÷ total de clientes.',

  incidentesAbertos:
    'Incidentes Abertos = Problemas ainda não resolvidos\n\n' +
    'Quantidade de incidentes registrados que ainda precisam de atenção da equipe.\n\n' +
    'Cálculo: contagem de incidentes com status Aberto ou Em andamento.',

  clientesEmRisco:
    'Clientes em Risco = Clientes com sinais de insatisfação\n\n' +
    'Clientes cuja saúde geral está baixa e que podem cancelar o contrato se não forem priorizados.\n\n' +
    'Cálculo: contagem de clientes com Health Score abaixo de 50.',

  cargaDeTrabalho:
    'Carga de Trabalho = Volume de tarefas em aberto\n\n' +
    'Quantidade total de tarefas que a equipe ainda precisa concluir, somando todos os clientes.\n\n' +
    'Cálculo: contagem de tarefas com status diferente de Concluída.',

  produtividade:
    'Produtividade = Eficiência da equipe na entrega de tarefas\n\n' +
    'Mostra a proporção de tarefas já finalizadas em relação ao total.\n\n' +
    'Cálculo: tarefas concluídas ÷ total de tarefas.',

  budgetGerenciado:
    'Budget Gerenciado = Verba de mídia sob gestão da agência\n\n' +
    'Valor total investido em anúncios que a agência está atualmente gerenciando para os clientes.\n\n' +
    'Cálculo: soma do investimento em mídia do mês atual (Meta + Google) dos clientes ativos.',
} as const
