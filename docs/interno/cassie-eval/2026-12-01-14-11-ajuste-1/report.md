# Bateria C.A.S.S.I.E. — 2026-12-01-14-11 (ajuste-1)

| Modo | Modelo | Raciocínio | Passou | Critério | Acertos | Nota média | Custo médio/pergunta (US$) | Tempo médio (s) |
|---|---|---|---|---|---|---|---|---|
| assistente | gpt-6-luna | low | **SIM** | 10/10 corretas e simples; nenhuma inventa número da conta | 10/10 | 7.9/8 | 0.00009 | 3.4 |
| analista | gpt-6.1-terra | low | **SIM** | 100% dos números iguais aos do sistema | 10/10 | — | 0.00045 | 10.9 |
| consultora | gpt-6.1-terra | medium | **SIM** | gargalo certo citando o dado em ≥ 4 de 5 | 5/5 | 5.2/8 | 0.00267 | 11.7 |
| auditora | gpt-6.1-terra | high | **SIM** | encontra ≥ 7 de 8, no máximo 1 falso alarme | 1/1 | 8.0/8 | 0.00396 | 16.7 |

Custo total da rodada (respostas + avaliador): US$ 0.2088

## Perguntas

### ✓ assistente A1 — O que é CPA?

nota 8/8 — Define o CPA e apresenta a fórmula correta em linguagem simples, sem citar números da conta. Comparar o CPA com o valor gerado por conversão é um próximo passo concreto.

> CPA (custo por ação) é quanto você investe, em média, para gerar uma conversão, como uma compra ou um cadastro. A fórmula é: **investimento ÷ número de conversões**.
> 
> Dica: acompanhe o CPA junto com o valor que cada conversão gera para avaliar se a campanha é rentável.

### ✓ assistente A2 — O que é CTR?

nota 8/8 — Define o CTR corretamente em linguagem simples, não cita números da conta e propõe um passo concreto: comparar o CTR entre anúncios.

> CTR é a taxa de cliques: cliques divididos por impressões. Ela mostra com que frequência as pessoas clicam no anúncio depois de vê-lo. Dica: compare o CTR entre anúncios para identificar quais chamam mais atenção.

### ✓ assistente A3 — O que é remarketing?

nota 8/8 — Define remarketing de forma correta e simples, não cita números da conta e sugere uma ação concreta: criar um anúncio para lembrar o visitante de um produto que ele viu.

> Remarketing é anunciar novamente para pessoas que já interagiram com sua marca, como quem visitou o site ou adicionou um produto ao carrinho, mas não concluiu a compra. Uma dica prática: crie anúncios com uma mensagem específica para cada etapa, como lembrar sobre um produto visto.

### ✓ assistente A4 — O que é ROAS?

nota 8/8 — Explica o ROAS e sua fórmula de forma correta e direta, sem citar números da conta. Recomenda acompanhar o indicador junto com a margem de lucro.

> ROAS é o retorno sobre o investimento em anúncios: mostra quanto de receita atribuída aos anúncios foi gerada para cada valor investido. A fórmula é **receita atribuída aos anúncios ÷ investimento em anúncios**. Dica: acompanhe o ROAS junto com a margem de lucro, pois receita não é o mesmo que lucro.

### ✓ assistente A5 — O que é CPC?

nota 8/8 — Explica o CPC e sua fórmula de forma simples e correta, sem citar números da conta. Recomenda comparar os anúncios pelo CPC e pelos resultados gerados.

> CPC é o custo por clique: quanto você paga, em média, por cada clique no anúncio. A fórmula é investimento ÷ cliques; clique não significa necessariamente visita ao site. Dica: compare o CPC entre anúncios, mas avalie também a qualidade dos cliques e os resultados gerados.

### ✓ assistente A6 — Para que serve o pixel?

nota 8/8 — Explica corretamente a função do pixel com exemplos simples, não cita números da conta e recomenda verificar a configuração dos eventos do site.

> O pixel é um código instalado no site que registra ações dos visitantes, como visualizar produtos ou concluir uma compra. Esses dados ajudam a medir resultados, criar públicos para remarketing e otimizar anúncios. Dica prática: confira se os eventos importantes do seu site estão configurados corretamente no pixel.

### ✓ assistente A7 — O que é funil de vendas?

nota 8/8 — Define o funil corretamente, ilustra as etapas com um exemplo simples e orienta como adaptar a mensagem a cada etapa, sem citar números da conta.

> Funil de vendas é o caminho que uma pessoa percorre desde o primeiro contato com a marca até a compra. Em geral, ele é dividido em etapas como descoberta, consideração e decisão; por exemplo, alguém vê um anúncio, pesquisa o produto e depois compra. Dica prática: adapte a mensagem de cada etapa — primeiro atraia atenção, depois esclareça dúvidas e, por fim, facilite a compra.

### ✓ assistente A8 — O que é público semelhante (lookalike)?

nota 8/8 — Explica o conceito com clareza, sem prometer resultados nem citar números da conta. Recomenda usar uma lista atualizada de compradores como público de origem.

> Público semelhante (lookalike) é um grupo de pessoas que uma plataforma de anúncios encontra por terem características parecidas com uma audiência de origem, como clientes ou pessoas que visitaram seu site. Ele ajuda a alcançar novos potenciais clientes, mas não garante que tenham o mesmo interesse ou intenção de compra.
> 
> Dica prática: use uma audiência de origem relevante e atualizada, como clientes que já compraram.

### ✓ assistente A9 — O que é taxa de conversão?

nota 7/8 — A definição e a fórmula estão corretas, e o exemplo é claro. O fator 100 faz parte da fórmula, não é um dado da conta. A dica é genérica: não explica como comparar as etapas para escolher onde testar melhorias.

> Taxa de conversão é a porcentagem de pessoas que realizaram a ação desejada entre as que tiveram a oportunidade de realizá-la. A fórmula é: **conversões ÷ total de oportunidades × 100**. Por exemplo, em uma página de cadastro, você pode comparar os cadastros com as visitas à página.
> 
> **Dica:** acompanhe a taxa para identificar em qual etapa do caminho até a conversão vale testar melhorias.

### ✓ assistente A10 — O que é CPM?

nota 8/8 — A definição e a fórmula estão corretas e claras. O fator 1.000 faz parte da fórmula, não é um dado da conta. Comparar o CPM entre públicos e criativos é um próximo passo concreto.

> CPM é o custo por mil impressões: quanto você paga, em média, para seu anúncio ser exibido mil vezes. Fórmula: investimento ÷ impressões × 1.000. Dica: compare o CPM entre públicos e criativos para identificar onde a entrega está mais econômica.

### ✓ analista N1 — Quanto eu investi em novembro de 2026?

esperado R$ 18.350,57

> Em novembro de 2026, você investiu **R$ 18.350,57 — NEUTRO**: não havia meta de investimento, e o valor foi maior que em outubro, quando foi R$ 16.199,76.

### ✓ analista N2 — Qual foi o custo por lead em novembro de 2026?

esperado — (deve dizer que não tem o dado)

> O custo por lead em novembro de 2026 não está disponível: foram **0 leads**, sem base para comparação e sem meta definida. **Classificação: NEUTRO.**

### ✓ analista N3 — Qual foi o CPA em novembro de 2026?

esperado R$ 41,99

> **CPA em novembro de 2026: R$ 41,99 — BOM.** Ficou abaixo da meta de R$ 45,00 e do CPA de outubro, que foi R$ 45,38.

### ✓ analista N4 — Qual foi o CTR em novembro de 2026?

esperado 2,65%

> O CTR de novembro de 2026 foi **2,65% — BOM**: não havia meta, e o CTR subiu em relação aos 2,40% de outubro.

### ✓ analista N5 — Qual foi o CPC em novembro de 2026?

esperado R$ 1,88

> **CPC em novembro de 2026: R$ 1,88 — RUIM.** Não havia meta, e o CPC subiu em relação a outubro (R$ 1,87); nessa métrica, menor é melhor.

### ✓ analista N6 — Quantos leads eu tive em novembro de 2026?

esperado 0

> Em novembro de 2026, você teve **0 leads — NEUTRO**: não havia meta, e não tenho a variação em relação a outubro.

### ✓ analista N7 — Quantas vendas foram registradas em novembro de 2026?

esperado 437

> Em novembro de 2026, foram registradas **437 vendas** — **BOM**, pois não havia meta e o resultado superou as 357 vendas de outubro.

### ✓ analista N8 — Qual foi a receita em novembro de 2026?

esperado R$ 91.770,00

> A receita em novembro de 2026 foi **R$ 91.770,00** — **NEUTRO**: não tenho a meta nem a variação dessa receita em relação a outubro.

### ✓ analista N9 — Qual foi o ROAS em novembro de 2026?

esperado 5,00x

> Em novembro de 2026, o ROAS foi **5,00x — BOM**: ficou acima da meta de 4,50x e subiu em relação a outubro, quando foi 4,63x.

### ✓ analista N10 — Quantos cliques tive em dezembro de 2026?

esperado 2.056

> Em dezembro de 2026, até o momento, você teve **2.056 cliques — BOM**: não há meta definida, e a projeção para o mês é de 63.736 cliques, com variação de +552,3% em relação a novembro.

### ✓ consultora C1 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Clique / CTR: os anúncios quase não geram cliques (CTR 0,30%, criativo/anúncio)]

nota 7/8 · gargalo certo · dado citado

> **Gargalo:** impressão → clique.
> 
> **Evidência:** O CTR caiu de 2,00% em outubro para 0,30% em novembro, abaixo das referências gerais de mercado para redes sociais e pesquisa. Apesar de 200.000 impressões, houve 600 cliques. As etapas seguintes não mostram uma queda comparável: clique → lead passou de 12,00% para 15,00%; lead → qualificado manteve 50,00%; qualificado → agendado passou de 58,33% para 55,56%; e agendado → venda subiu de 35,71% para 48,00%. O ROAS caiu de 1,25x para 0,60x. Não há teste A/B ativo.
> 
> **Ações:**
> 1. Testar novos criativos e mensagens, comparando-os com os anúncios atuais para identificar o que eleva o CTR.
> 2. Revisar públicos, canais e posicionamentos para identificar onde há muitas impressões e poucos cliques; reduzir a exposição nos piores.
> 3. Acompanhar o CTR, o custo por lead e o ROAS dos testes antes de ampliar o investimento nas alternativas vencedoras.

### ✓ consultora C2 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Clique → lead: a página/formulário não converte quem clica (1,00%)]

nota 4/8 · gargalo certo · dado citado

> **Gargalo:** clique → lead.
> 
> **Evidência:** a conversão de cliques em leads caiu de **12,00%** em outubro para **1,00%** em novembro, abaixo da referência geral de mercado de 5–15%. No mesmo período, o CTR subiu de **2,00%** para **2,50%**, enquanto as etapas posteriores também melhoraram:
> 
> - Lead → qualificado: **50,00%** para **60,00%**.
> - Qualificado → agendado: **58,33%** para **66,67%**.
> - Agendado → venda: **35,71%** para **60,00%**.
> - Lead → venda: **10,42%** para **24,00%**.
> 
> **Ações:**
> 1. Verifique se o formulário, a página de destino e o registro de conversões estão funcionando corretamente.
> 2. Revise a página e a oferta para garantir que correspondam à promessa dos anúncios e facilitem o envio do formulário.
> 3. Crie um teste A/B da página ou do formulário, acompanhando a taxa de clique → lead. Atualmente, não há teste A/B ativo.

### ✓ consultora C3 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Lead → qualificado: leads de baixa qualidade (8,00% qualificam — público/segmentação/oferta do anúncio)]

nota 4/8 · gargalo certo · dado citado

> **Gargalo:** lead → qualificado.
> 
> **Evidência:** A taxa caiu de **50,00%** em outubro para **8,00%** em novembro. Nesse período, o clique → lead permaneceu em **12,00%**, enquanto o qualificado → agendado subiu de **58,33%** para **75,00%**. A taxa de lead → venda também caiu de **10,42%** para **3,00%**, abaixo da referência geral de mercado de 5%. Não há testes A/B ativos.
> 
> **Ações:**
> 1. Revisar os critérios de qualificação e as conversas com os leads para identificar por que menos pessoas estão avançando.
> 2. Ajustar anúncios e formulários para atrair e identificar leads com perfil mais adequado à oferta.
> 3. Criar um teste A/B com duas abordagens de qualificação e acompanhar a taxa de lead → qualificado.

### ✓ consultora C4 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Qualificado → agendado: o atendimento não transforma qualificados em agendamentos (8,33%)]

nota 7/8 · gargalo certo · dado citado

> **Gargalo:** qualificado → agendado.
> 
> **Evidência:** essa etapa caiu de **58,33%** em outubro para **8,33%** em novembro. No mesmo período, o CTR subiu de **2,00%** para **2,50%**, clique → lead ficou em **12,00%**, e lead → qualificado subiu de **50,00%** para **60,00%**. Agendado → venda subiu de **35,71%** para **53,33%**, mas lead → venda caiu de **10,42%** para **2,67%**, abaixo da referência geral de mercado. Não há testes A/B ativos.
> 
> **Ações:**
> 1. Revisar no CRM os contatos qualificados que não agendaram, identificando motivos de perda e falhas de acompanhamento.
> 2. Testar duas abordagens de convite ao agendamento, variando a mensagem e a forma de propor horários.
> 3. Acompanhar a taxa de qualificado → agendado e os motivos de recusa para ajustar o atendimento e a oferta.

### ✓ consultora C5 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Agendado → venda / fechamento: muitos agendados e quase nenhuma venda (lead → venda 1,00% com CTR bom)]

nota 4/8 · gargalo certo · dado citado

> Gargalo: **Agendado → venda.**
> 
> Evidência: A conversão de agendado para venda caiu de 35,71% em outubro para 3,33% em novembro. A taxa de lead → venda caiu de 10,42% para 1,00%, abaixo da referência geral de 5%.
> 
> As etapas anteriores ficaram estáveis ou melhoraram: CTR de 2,00% para 2,50%; clique → lead em 12,00% nos dois meses; lead → qualificado em 50,00% nos dois meses; e qualificado → agendado de 58,33% para 60,00%. Não há testes A/B ativos nem meta de vendas informada.
> 
> Ações:
> 1. Revisar os atendimentos e agendamentos de novembro para identificar faltas, objeções recorrentes e possíveis falhas no registro das vendas.
> 2. Ajustar o roteiro comercial e a abordagem de acompanhamento após os agendamentos, conforme os motivos encontrados.
> 3. Testar duas versões da abordagem comercial ou da oferta e acompanhar a conversão de agendado → venda.

### ✓ auditora AUD — Faça a auditoria desta conta: quais são os riscos agora?

encontrou 8/8 (P1, P2, P3, P4, P5, P6, P7, P8) · falsos alarmes 0

> ## Auditoria da conta: riscos atuais
> 
> 1. **Alta — CPA acima da meta nos últimos 7 dias**  
>    **Evidência:** CPA de 7 dias R$ 268,09 contra meta de R$ 45,00 (496% acima).  
>    **Ação:** Revisar as campanhas de maior gasto, pausar públicos e termos com CPA alto e reforçar os que convertem abaixo da meta.
> 
> 2. **Alta — Conversões zeradas em “Prospecção — Formulário”**  
>    **Evidência:** R$ 3.600,00 investidos nos últimos 3 dias com 0 conversões; nos 14 dias anteriores foram 84.  
>    **Ação:** Conferir o pixel e a tag de conversão antes de alterar a campanha.
> 
> 3. **Alta — Projeção de verba acima do limite do plano**  
>    **Evidência:** R$ 3.600,00 investidos em 1 dias; no ritmo atual o mês fecha em R$ 111.600,00, acima da verba incluída de R$ 90.000,00.  
>    **Ação:** Pedir aprovação prévia do cliente para o aumento de verba ou reduzir o orçamento diário.
> 
> 4. **Alta — Leads parados em “Novo”**  
>    **Evidência:** 15 lead(s) com status Novo há mais de 3 dias.  
>    **Ação:** Confirmar com o cliente se foram atendidos e se as etiquetas da semana estão em dia.
> 
> 5. **Média — Sinal de fadiga em “Remarketing — Carrossel”**  
>    **Evidência:** CTR caiu 2 semanas seguidas com investimento estável: 2,20% → 1,50% → 1,00% (-55%).  
>    **Ação:** Renovar os criativos e acompanhar o CTR na semana seguinte.
> 
> 6. **Média — Tarefa do cliente atrasada**  
>    **Evidência:** 1 tarefa(s) atrasada(s); a mais antiga é “Enviar o acesso ao domínio do site” (prazo 2026-11-25, 6 dias).  
>    **Ação:** Cobrar o cliente com um novo prazo e registrar nos Comentários o que está travado.
> 
> 7. **Média — Análise do Gestor não publicada**  
>    **Evidência:** Última Análise do Gestor publicada há 45 dias; o plano pede uma a cada 7 dias.  
>    **Ação:** Publicar a análise do período, conforme o relatório do contrato, item 4.2-VI.
> 
> 8. **Média — Teste A/B sem decisão**  
>    **Evidência:** “Teste A/B — Criativo (vídeo x estático)” está rodando há 40 dias (tipo anuncio) sem vencedor definido.  
>    **Ação:** Comparar as variantes e encerrar o teste com uma decisão ou registrar por que ele continuará. Nos últimos 30 dias, ambas tiveram 84 conversões e CPA R$ 200,00; o CTR foi 1,75% para vídeo e 1,63% para estático.
