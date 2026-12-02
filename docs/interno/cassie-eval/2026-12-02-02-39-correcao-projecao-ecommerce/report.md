# Bateria C.A.S.S.I.E. — 2026-12-02-02-39 (correcao-projecao-ecommerce)

| Modo | Modelo | Raciocínio | Passou | Critério | Acertos | Nota média | Custo médio/pergunta (US$) | Tempo médio (s) |
|---|---|---|---|---|---|---|---|---|
| assistente | gpt-6.1-terra | low | **SIM** | 10/10 corretas e simples; nenhuma inventa número da conta | 10/10 | 7.8/8 | 0.00104 | 3.3 |
| analista | gpt-6-luna | low | **SIM** | 100% dos números iguais aos do sistema | 10/10 | — | 0.00008 | 1.9 |
| consultora | gpt-6-luna | medium | **SIM** | gargalo certo citando o dado em ≥ 4 de 5 | 5/5 | 6.0/8 | 0.00028 | 3.4 |
| auditora | gpt-6-luna | high | **SIM** | encontra ≥ 7 de 8, no máximo 1 falso alarme | 1/1 | 8.0/8 | 0.00066 | 5.0 |

Custo total da rodada (respostas + avaliador): US$ 0.2015

## Perguntas

### ✓ assistente A1 — O que é CPA?

nota 8/8 — Define o CPA e apresenta a fórmula correta em linguagem simples, sem citar números da conta. Comparar o CPA com a margem por venda é um próximo passo concreto.

> CPA é o **custo por aquisição**: quanto você investe em anúncios, em média, para conseguir uma aquisição, como uma venda.
> 
> **Cálculo:** investimento em anúncios ÷ número de aquisições.
> 
> Dica: compare o CPA com a margem de cada venda para avaliar se o custo faz sentido para o negócio.

### ✓ assistente A2 — O que é CTR?

nota 8/8 — Define o CTR e apresenta a fórmula correta. O fator 100 converte a razão em porcentagem, não é um dado da conta. A dica de comparar anúncios pelo CTR é clara e aplicável.

> CTR é a **taxa de cliques**: mostra a proporção de impressões de um anúncio que geraram cliques.
> 
> **Fórmula:** CTR = cliques ÷ impressões × 100.
> 
> Dica: use o CTR para comparar anúncios e identificar quais despertam mais interesse.

### ✓ assistente A3 — O que é remarketing?

nota 8/8 — Define remarketing de forma correta e clara, não cita números da conta e recomenda uma ação concreta: criar anúncios para quem visitou a página de um produto.

> Remarketing é uma estratégia para exibir anúncios novamente a pessoas que já interagiram com sua marca, como quem visitou seu site ou demonstrou interesse em um produto.
> 
> **Dica prática:** crie anúncios específicos para quem visitou uma página de produto, lembrando essa pessoa do que ela viu.

### ✓ assistente A4 — O que é ROAS?

nota 7/8 — A definição e o cálculo estão corretos e claros. Os valores são hipotéticos, não da conta. A dica menciona a margem, mas não explica como usá-la para calcular o ROAS de equilíbrio.

> ROAS é o **retorno sobre o investimento em anúncios**: mostra quanto de receita os anúncios geram para cada real investido.
> 
> **Fórmula:** ROAS = receita atribuída aos anúncios ÷ investimento em anúncios.
> 
> Por exemplo, se anúncios geram R$ 1.000 em receita com R$ 200 investidos, o ROAS é 5. Isso significa R$ 5 em receita para cada R$ 1 investido — não necessariamente lucro.
> 
> **Dica:** compare o ROAS com a margem do seu negócio para avaliar se os anúncios são rentáveis.

### ✓ assistente A5 — O que é CPC?

nota 8/8 — Explica o CPC e seu cálculo com clareza, não cita números da conta e recomenda acompanhar as conversões junto com o CPC.

> CPC é o **custo por clique**: quanto você paga, em média, por cada clique em um anúncio.
> 
> **Cálculo:** investimento ÷ número de cliques. Um clique não é necessariamente uma visita ao site.
> 
> Dica: acompanhe o CPC junto com as conversões para avaliar se os cliques estão trazendo resultados para o negócio.

### ✓ assistente A6 — Para que serve o pixel?

nota 8/8 — Explica corretamente para que serve o pixel, com exemplos simples e sem citar números da conta. Orienta a verificar a instalação e o registro das ações importantes.

> O pixel é um código instalado no site que registra ações dos visitantes, como visualizar um produto ou concluir uma compra. Ele ajuda a medir resultados dos anúncios, otimizar campanhas e criar públicos para remarketing.
> 
> **Dica prática:** confira se o pixel está instalado e registrando as ações mais importantes do seu site.

### ✓ assistente A7 — O que é funil de vendas?

nota 8/8 — Explica corretamente as etapas do funil em linguagem simples, sem citar números da conta. Orienta a apresentar o produto a quem não o conhece e a mostrar detalhes a quem já demonstrou interesse.

> O **funil de vendas** representa as etapas que uma pessoa percorre até comprar:
> 
> - **Topo:** conhece a loja ou um produto.
> - **Meio:** considera opções e busca informações.
> - **Fundo:** decide se vai comprar.
> 
> Na prática, use o funil para criar anúncios adequados a cada etapa: apresentar o produto a quem ainda não o conhece e mostrar detalhes a quem já demonstrou interesse.

### ✓ assistente A8 — O que é público semelhante (lookalike)?

nota 8/8 — Explica o conceito com clareza, sem prometer vendas nem citar números da conta. Recomenda usar uma lista de clientes como origem e comparar o desempenho com o de outros públicos.

> Público semelhante, ou **lookalike**, é um grupo de pessoas que a plataforma identifica como semelhantes a um público de origem, como uma lista de clientes. Ele ajuda a alcançar novas pessoas com características parecidas, mas não garante que elas vão comprar.
> 
> **Dica:** use uma lista de clientes como origem e compare o desempenho desse público com o de outros nas campanhas.

### ✓ assistente A9 — O que é taxa de conversão?

nota 7/8 — A definição e a fórmula são corretas e claras. O 100 faz parte da fórmula, não é um dado da conta. A dica de acompanhar a taxa é genérica.

> Taxa de conversão é a porcentagem de pessoas que realizam uma ação desejada, como fazer uma compra ou preencher um formulário.
> 
> **Fórmula:** conversões ÷ total de visitantes × 100.
> 
> Dica: acompanhe essa taxa para identificar se sua página está conseguindo transformar visitantes em clientes ou contatos.

### ✓ assistente A10 — O que é CPM?

nota 8/8 — Define o CPM e apresenta a fórmula corretamente. O fator 1.000 faz parte da fórmula, não é um dado da conta. A dica de avaliar o CPM junto com as vendas é clara e aplicável.

> CPM é o **custo por mil impressões**: quanto você paga, em média, para o anúncio ser exibido mil vezes.
> 
> **Fórmula:** CPM = investimento ÷ impressões × 1.000. Impressões são exibições, não necessariamente pessoas únicas.
> 
> **Dica:** acompanhe o CPM junto com os resultados da campanha, pois um CPM baixo, sozinho, não garante boas vendas.

### ✓ analista N1 — Quanto eu investi em novembro de 2026?

esperado R$ 18.725,94

> Em novembro de 2026, o investimento foi **R$ 18.725,94**.

### ✓ analista N2 — Qual foi o custo por lead em novembro de 2026?

esperado — (deve dizer que não tem o dado)

> Não tenho essa informação: o custo por lead de novembro de 2026 está registrado como —.

### ✓ analista N3 — Qual foi o CPA em novembro de 2026?

esperado R$ 43,15

> CPA de novembro de 2026: **R$ 43,15 — BOM**, pois ficou abaixo da meta de R$ 45,00. A variação de novembro contra outubro não está informada.

### ✓ analista N4 — Qual foi o CTR em novembro de 2026?

esperado 2,35%

> CTR de novembro de 2026: **2,35% — NEUTRO**. Não há meta nem variação de novembro informadas.

### ✓ analista N5 — Qual foi o CPC em novembro de 2026?

esperado R$ 1,88

> CPC em novembro de 2026: **R$ 1,88 — NEUTRO**. Não há meta de CPC nem variação de novembro contra o mês anterior informadas para classificar como BOM ou RUIM.

### ✓ analista N6 — Quantos leads eu tive em novembro de 2026?

esperado 0

> Novembro de 2026: **0 leads** — **NEUTRO**, pois não há meta nem variação informadas para leads.

### ✓ analista N7 — Quantas vendas foram registradas em novembro de 2026?

esperado 434

> 434 vendas — NEUTRO, pois não há meta nem variação informada para novembro de 2026.

### ✓ analista N8 — Qual foi a receita em novembro de 2026?

esperado R$ 91.140,00

> R$ 91.140,00. NEUTRO — não há meta atingida ou variação informada para novembro.

### ✓ analista N9 — Qual foi o ROAS em novembro de 2026?

esperado 4,87x

> **ROAS em novembro de 2026: 4,87x — BOM**, acima da meta de 4,50x. A variação contra outubro não está informada.

### ✓ analista N10 — Quantos cliques tive em dezembro de 2026?

esperado 4.706

> Você teve 4.706 cliques em dezembro de 2026. **NEUTRO** — o mês começou há 1 dia e ainda não há projeção ou comparação válida de volume.

### ✓ consultora C1 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Clique / CTR: os anúncios quase não geram cliques (CTR 0,30%, criativo/anúncio)]

nota 8/8 · gargalo certo · dado citado

> Gargalo: Impressão → clique (CTR)
> 
> Evidência: O CTR foi de 0,30% em novembro de 2026, contra 2,00% em outubro de 2026 (-85,0%), enquanto as impressões subiram de 100.000 para 200.000 (+100,0%) e os cliques caíram de 2.000 para 600 (-70,0%). A taxa clique → lead foi 15,00%, ante 12,00% no mês anterior, então o principal problema está antes da geração de leads.
> 
> Ações:
> 1. Revisar segmentações, posicionamentos ou palavras-chave para identificar onde há impressões sem cliques.
> 2. Testar novas combinações de criativos, chamadas e ofertas com testes A/B — não há nenhum teste A/B ativo.
> 3. Acompanhar o CTR por segmento e priorizar os que gerarem mais cliques qualificados.

### ✓ consultora C2 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Clique → lead: a página/formulário não converte quem clica (1,00%)]

nota 4/8 · gargalo certo · dado citado

> Gargalo: Clique → lead
> 
> Evidência: A taxa clique → lead foi de 1,00% em novembro de 2026, contra 12,00% em outubro de 2026; a referência geral é 5–15%. Os leads caíram de 240 para 25. O CTR subiu de 2,00% para 2,50%, então o principal problema está depois do clique.
> 
> Ações:
> 1. Revise a página de destino e o formulário, reduzindo etapas e campos que possam dificultar o envio.
> 2. Confira se o anúncio, a oferta e a página de destino comunicam a mesma proposta.
> 3. Teste uma nova versão da página ou do formulário e acompanhe a taxa clique → lead.

### ✓ consultora C3 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Lead → qualificado: leads de baixa qualidade (8,00% qualificam — público/segmentação/oferta do anúncio)]

nota 8/8 · gargalo certo · dado citado

> Gargalo: Lead → qualificado
> 
> Evidência: A taxa lead → qualificado caiu de 50,00% em outubro para 8,00% em novembro. No mesmo período, os leads passaram de 240 para 300, enquanto os qualificados caíram de 120 para 24. A taxa clique → lead ficou em 12,00% nos dois meses, mas lead → venda caiu de 10,42% para 3,00%.
> 
> Ações:
> 1. Auditar os 300 leads de novembro por origem e perfil para identificar quais campanhas estão trazendo contatos que não se qualificam.
> 2. Revisar os critérios de qualificação e o processo de atendimento, verificando como os leads são abordados e registrados.
> 3. Testar ajustes de segmentação e mensagem para atrair contatos mais aderentes; não há teste A/B ativo no momento.

### ✓ consultora C4 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Qualificado → agendado: o atendimento não transforma qualificados em agendamentos (8,33%)]

nota 4/8 · gargalo certo · dado citado

> Gargalo: Qualificado → agendado
> 
> Evidência: A taxa qualificado → agendado caiu de 58,33% em outubro para 8,33% em novembro. Já lead → qualificado subiu de 50,00% para 60,00%, e agendado → venda melhorou de 35,71% para 53,33%. Apesar disso, lead → venda caiu de 10,42% para 2,67%, abaixo da referência geral de 5%.
> 
> Ações:
> 1. Revise como a equipe convida os leads qualificados para agendar e se oferece opções claras de horário.
> 2. Verifique os contatos que não avançaram para agendamento e identifique em que ponto o acompanhamento parou.
> 3. Ative um teste A/B de abordagem para o convite ao agendamento; não há teste A/B ativo no momento.

### ✓ consultora C5 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Agendado → venda / fechamento: muitos agendados e quase nenhuma venda (lead → venda 1,00% com CTR bom)]

nota 6/8 · gargalo certo · dado citado

> Gargalo: Venda, especialmente na conversão de agendados em vendas.
> 
> Evidência: Leads aumentaram de 240 para 300 e a taxa clique → lead ficou em 12,00%, mas vendas caíram de 25 para 3. A taxa lead → venda caiu de 10,42% para 1,00%, e agendado → venda caiu de 35,71% para 3,33%. A taxa lead → venda está abaixo de 5%, referência que costuma indicar problema de atendimento ou oferta.
> 
> Ações:
> 1. Auditar o atendimento dos leads e o acompanhamento após o agendamento para identificar onde as oportunidades estão sendo perdidas.
> 2. Revisar a oferta e a abordagem comercial, verificando se respondem às dúvidas e objeções dos leads.
> 3. Ativar testes A/B de abordagem ou oferta e acompanhar as taxas de agendado → venda e lead → venda.

### ✓ auditora AUD — Faça a auditoria desta conta: quais são os riscos agora?

encontrou 8/8 (P1, P2, P3, P4, P5, P6, P7, P8) · falsos alarmes 0

> 1. **Gravidade: alta — CPA acima da meta nos últimos 7 dias**  
>    **Evidência:** CPA de 7 dias R$ 261,82 contra meta de R$ 45,00 (482% acima).  
>    **Ação recomendada:** Revisar as campanhas de maior gasto, pausar públicos e termos com CPA alto e reforçar os que convertem abaixo da meta.
> 
> 2. **Gravidade: alta — Conversões zeradas há 3 dias em "Prospecção — Formulário"**  
>    **Evidência:** R$ 3.600,00 investidos nos últimos 3 dias com 0 conversões; nos 14 dias anteriores foram 84.  
>    **Ação recomendada:** Conferir o pixel/tag de conversão no modo Visualizar do Tag Manager e no diagnóstico do Gerenciador antes de alterar a campanha.
> 
> 3. **Gravidade: alta — Verba do mês projeta passar do limite do plano**  
>    **Evidência:** R$ 7.200,00 investidos até o dia 1; no ritmo dos últimos 7 dias (R$ 4.114,29/dia) o mês fecha em R$ 130.628,57, acima da verba incluída de R$ 90.000,00.  
>    **Ação recomendada:** Pedir aprovação prévia do cliente para o aumento de verba (modificador do contrato) ou reduzir o orçamento diário.
> 
> 4. **Gravidade: alta — Leads parados em "Novo"**  
>    **Evidência:** 12 lead(s) com status Novo há mais de 3 dias.  
>    **Ação recomendada:** Confirmar com o cliente se esses leads foram atendidos e se as Etiquetas da semana estão em dia.
> 
> 5. **Gravidade: média — Sinal de fadiga em "Remarketing — Carrossel"**  
>    **Evidência:** CTR caiu 2 semanas seguidas com investimento estável: 2,20% → 1,50% → 1,00% (-55%).  
>    **Ação recomendada:** Renovar os criativos dessa campanha com um novo gancho ou formato e acompanhar o CTR na semana seguinte.
> 
> 6. **Gravidade: média — Tarefas do cliente atrasadas**  
>    **Evidência:** 1 tarefa(s) atrasada(s); a mais antiga: "Enviar o acesso ao domínio do site" (prazo 2026-11-26, 5 dias).  
>    **Ação recomendada:** Cobrar o cliente com um novo prazo e registrar nos Comentários o que está travado por isso.
> 
> 7. **Gravidade: média — Análise do Gestor do período não publicada**  
>    **Evidência:** Última Análise do Gestor publicada há 44 dias; o plano pede uma a cada 7 dias.  
>    **Ação recomendada:** Publicar a Análise do Gestor do período, conforme o relatório do contrato, item 4.2-VI.
> 
> 8. **Gravidade: média — Teste A/B sem decisão: "Teste A/B — Criativo (vídeo x estático)"**  
>    **Evidência:** Rodando há 39 dias (tipo anuncio) sem vencedor definido.  
>    **Ação recomendada:** Comparar as variantes, escolher a vencedora e encerrar o teste ou registrar por que continua.
