# Bateria C.A.S.S.I.E. — 2026-12-01-17-46 (forte)

| Modo | Modelo | Raciocínio | Passou | Critério | Acertos | Nota média | Custo médio/pergunta (US$) | Tempo médio (s) |
|---|---|---|---|---|---|---|---|---|
| assistente | gpt-6.2-astra | low | **SIM** | 10/10 corretas e simples; nenhuma inventa número da conta | 10/10 | 8.0/8 | 0.00678 | 5.3 |
| analista | gpt-6.2-astra | low | **SIM** | 100% dos números iguais aos do sistema | 10/10 | — | 0.01158 | 3.7 |
| consultora | gpt-6.2-astra | medium | **SIM** | gargalo certo citando o dado em ≥ 4 de 5 | 5/5 | 7.8/8 | 0.02221 | 10.1 |
| auditora | gpt-6.2-astra | high | **SIM** | encontra ≥ 7 de 8, no máximo 1 falso alarme | 1/1 | 8.0/8 | 0.04692 | 12.8 |

Custo total da rodada (respostas + avaliador): US$ 0.5290

## Perguntas

### ✓ assistente A1 — O que é CPA?

nota 8/8 — Explica o CPA e sua fórmula com clareza, sem citar números da conta, e orienta a comparar campanhas com a mesma ação de conversão.

> CPA significa **custo por ação**. Ele mostra quanto você gastou em anúncios, em média, para gerar a ação que definiu como conversão, como uma compra ou um cadastro.
> 
> **CPA = investimento em anúncios ÷ número de conversões.**
> 
> Dica prática: compare o CPA de campanhas com o mesmo objetivo — custo por compra com custo por compra, por exemplo.

### ✓ assistente A2 — O que é CTR?

nota 8/8 — Define o CTR com clareza, apresenta a fórmula correta sem citar números da conta e recomenda comparar duas versões de anúncio em condições semelhantes.

> CTR é a **taxa de cliques**: ela mostra a frequência com que um anúncio recebe cliques em relação ao número de vezes que foi exibido. A fórmula em porcentagem é **CTR (%) = (cliques ÷ impressões) × 100**.
> 
> **Dica prática:** compare o CTR de duas versões de um anúncio exibidas em condições semelhantes para ver qual gera mais cliques por impressão.

### ✓ assistente A3 — O que é remarketing?

nota 8/8 — Define remarketing corretamente, dá um exemplo claro sem citar números da conta e recomenda excluir da campanha de carrinho abandonado quem já comprou.

> Remarketing é a estratégia de mostrar anúncios a quem já interagiu com sua loja. Por exemplo, quem colocou um produto no carrinho, mas não finalizou a compra, pode ver um anúncio lembrando desse item.
> 
> **Dica prática:** em uma campanha de carrinho abandonado, exclua quem já concluiu a compra para evitar lembretes desnecessários.

### ✓ assistente A4 — O que é ROAS?

nota 8/8 — Explica o ROAS com clareza, apresenta a fórmula correta e distingue receita de lucro sem citar números da conta. A dica de comparar campanhas usando o mesmo período e a mesma janela de atribuição é concreta e aplicável.

> ROAS é o retorno sobre o investimento em anúncios: ele mostra quanta receita foi atribuída aos anúncios para cada real investido em mídia. A fórmula é **ROAS = receita atribuída aos anúncios ÷ investimento em mídia**.
> 
> ROAS mede receita, não lucro. **Dica:** ao comparar campanhas, use o mesmo período e a mesma janela de atribuição.

### ✓ assistente A5 — O que é CPC?

nota 8/8 — Explica o CPC médio e sua fórmula em linguagem simples, sem citar números da conta. Recomenda comparar o CPC e as conversões de cada anúncio.

> **CPC (custo por clique)** é o valor médio que você paga por um clique no anúncio. A fórmula é **CPC = investimento ÷ número de cliques**. Um clique não garante uma visita ao site: a pessoa pode sair antes de a página carregar.
> 
> **Dica:** ao comparar anúncios, veja o CPC junto com as conversões. O clique mais barato nem sempre traz mais vendas.

### ✓ assistente A6 — Para que serve o pixel?

nota 8/8 — Explica corretamente a função do pixel com um exemplo simples, não cita números da conta e propõe uma compra de teste para verificar se o evento é registrado sem duplicação.

> O pixel é um código instalado no site que envia à plataforma de anúncios informações sobre ações como visualizar um produto ou concluir uma compra. Ele ajuda a medir quais anúncios geram conversões, a otimizar campanhas e a criar públicos de remarketing — por exemplo, para mostrar anúncios a quem viu um produto, mas não comprou.
> 
> **Dica prática:** faça uma compra de teste e confira se o pixel registra o evento de compra apenas uma vez, após a confirmação do pedido.

### ✓ assistente A7 — O que é funil de vendas?

nota 8/8 — Define o funil corretamente, ilustra as etapas com um exemplo simples e indica como adaptar a mensagem a cada público, sem citar números da conta.

> Funil de vendas é um modelo que representa as etapas pelas quais uma pessoa passa desde o primeiro contato com uma marca até a compra. Por exemplo: ela descobre um produto em um anúncio (topo do funil), compara opções e lê avaliações (meio) e decide comprar (fundo).
> 
> **Dica prática:** adapte a mensagem à etapa. Apresente o produto a quem ainda não o conhece e esclareça dúvidas de quem já está considerando a compra.

### ✓ assistente A8 — O que é público semelhante (lookalike)?

nota 8/8 — Define o conceito corretamente, dá um exemplo simples e recomenda usar compradores como referência para campanhas de vendas, sem citar números da conta.

> **Público semelhante (lookalike)** é um grupo de pessoas que a plataforma de anúncios identifica por terem características em comum com um público de referência. Por exemplo, se a referência for uma lista de clientes, a plataforma busca novas pessoas com perfil parecido para receber seus anúncios.
> 
> **Dica prática:** se o objetivo é vender, use como referência quem já comprou, em vez de quem apenas visitou o site.

### ✓ assistente A9 — O que é taxa de conversão?

nota 8/8 — Explica corretamente a fórmula, esclarece por que usar cliques no exemplo de pesquisa e orienta a comparar campanhas pela mesma ação de conversão. Não cita números da conta.

> A **taxa de conversão** mostra quantas conversões, como compras ou cadastros, são registradas em relação às interações com um anúncio. A fórmula é: **(conversões ÷ interações que podem gerar uma conversão) × 100**. Em uma campanha de pesquisa, por exemplo, essas interações são os cliques no anúncio, não as visitas ao site.
> 
> **Dica prática:** ao comparar campanhas, use a mesma ação de conversão nas duas: compra com compra ou cadastro com cadastro.

### ✓ assistente A10 — O que é CPM?

nota 8/8 — Define CPM com clareza e apresenta a fórmula correta. O número 1.000 faz parte da fórmula, não é um dado da conta. Comparar o CPM de campanhas com o mesmo objetivo é uma ação concreta.

> **CPM (custo por mil impressões)** é o custo médio para exibir um anúncio mil vezes. Se a mesma pessoa vê o anúncio mais de uma vez, cada exibição conta como uma impressão.
> 
> **Fórmula:** CPM = (investimento ÷ número de impressões) × 1.000.
> 
> **Dica prática:** compare o CPM de campanhas com o mesmo objetivo para ver onde custa menos gerar mil exibições.

### ✓ analista N1 — Quanto eu investi em novembro de 2026?

esperado R$ 19.876,54

> Em novembro de 2026, você investiu **R$ 19.876,54**. **NEUTRO:** o investimento aumentou em relação a outubro, mas não havia meta de investimento.

### ✓ analista N2 — Qual foi o custo por lead em novembro de 2026?

esperado — (deve dizer que não tem o dado)

> Em novembro de 2026, o custo por lead ficou **indisponível (—)**, pois foram registrados **0 leads**. **NEUTRO:** não havia meta para a métrica nem base de comparação com outubro.

### ✓ analista N3 — Qual foi o CPA em novembro de 2026?

esperado R$ 39,91

> O CPA de novembro de 2026 foi de **R$ 39,91 — BOM**, pois ficou abaixo da meta de R$ 45,00 e caiu em relação a outubro, quando foi de R$ 44,53.

### ✓ analista N4 — Qual foi o CTR em novembro de 2026?

esperado 2,36%

> O CTR de novembro de 2026 foi de **2,36% — BOM**: mesmo sem meta definida, houve uma leve melhora em relação a outubro (2,35%).

### ✓ analista N5 — Qual foi o CPC em novembro de 2026?

esperado R$ 1,85

> O CPC de novembro de 2026 foi de **R$ 1,85**. **RUIM** na comparação com outubro: não havia meta definida, mas o custo por clique subiu em relação aos R$ 1,84 de outubro, e nessa métrica quanto menor, melhor.

### ✓ analista N6 — Quantos leads eu tive em novembro de 2026?

esperado 0

> Você teve **0 leads** em novembro de 2026. **NEUTRO:** não havia meta de leads, e o resultado foi igual ao de outubro.

### ✓ analista N7 — Quantas vendas foram registradas em novembro de 2026?

esperado 498

> A Loja Aurora informou **498 vendas** em novembro de 2026. **BOM** — não havia meta de vendas, mas o volume superou as 395 vendas de outubro.

### ✓ analista N8 — Qual foi a receita em novembro de 2026?

esperado R$ 104.580,00

> A receita da Loja Aurora em novembro de 2026 foi de **R$ 104.580,00**. **BOM:** superou a meta mensal de R$ 95.000,00 e ficou acima da receita de outubro, de R$ 82.950,00.

### ✓ analista N9 — Qual foi o ROAS em novembro de 2026?

esperado 5,26x

> O ROAS de novembro de 2026 foi de **5,26x — BOM**, pois superou a meta de **4,50x** e ficou acima dos **4,72x** de outubro.

### ✓ analista N10 — Quantos cliques tive em dezembro de 2026?

esperado 1.494

> Você teve **1.494 cliques** em dezembro de 2026 até agora (parcial: 1 de 31 dias).
> 
> **BOM:** não há meta de cliques, mas a projeção é de 46.314 cliques no mês, uma variação de +330,0% em relação a novembro.

### ✓ consultora C1 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Clique / CTR: os anúncios quase não geram cliques (CTR 0,30%, criativo/anúncio)]

nota 7/8 · gargalo certo · dado citado

> Gargalo: impressão → clique. Os anúncios tiveram mais impressões em novembro, mas geraram menos cliques.
> 
> Evidência: de outubro para novembro, as impressões passaram de 100.000 para 200.000 (+100,0%), mas os cliques caíram de 2.000 para 600 (-70,0%). O CTR caiu de 2,00% para 0,30% (-85,0%), abaixo das referências gerais tanto para redes sociais quanto para pesquisa.
> 
> Depois do clique, a conversão melhorou: clique → lead subiu de 12,00% para 15,00%, e lead → venda passou de 10,42% para 13,33%. Lead → qualificado permaneceu em 50,00%; qualificado → agendado recuou de 58,33% para 55,56%, mas agendado → venda subiu de 35,71% para 48,00%. Não há meta de CTR nem teste A/B ativo.
> 
> Ações:
> 1. Compare outubro e novembro por campanha, anúncio e posicionamento para identificar onde as impressões cresceram sem gerar cliques.
> 2. No segmento em que a queda de CTR foi maior, inicie um teste A/B: mantenha o público e o posicionamento e altere apenas o título do anúncio.
> 3. Antes de realocar verba, confirme que a variante melhora o CTR sem reduzir a conversão de clique → lead, hoje em 15,00%.

### ✓ consultora C2 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Clique → lead: a página/formulário não converte quem clica (1,00%)]

nota 8/8 · gargalo certo · dado citado

> Gargalo: **clique → lead**. A campanha gerou mais cliques, mas uma parcela muito menor deles virou lead.
> 
> Evidência: De outubro para novembro, o CTR subiu de 2,00% para 2,50%, mas a taxa de clique → lead caiu de 12,00% para 1,00%. Foi a única etapa cuja taxa piorou: lead → qualificado subiu de 50,00% para 60,00%, qualificado → agendado de 58,33% para 66,67% e agendado → venda de 35,71% para 60,00%. O custo por lead passou de R$ 41,67 para R$ 400,00%. Não há teste A/B ativo que explique a queda.
> 
> Ações:
> 1. Faça um cadastro de teste do anúncio até o recebimento do lead. Confira se o formulário aceita o envio, se o contato chega ao atendimento e se a conversão é registrada.
> 2. Compare outubro e novembro por campanha, anúncio e página de destino para localizar onde a taxa de clique → lead caiu. Nesse ponto, confira se a página entrega o que o anúncio promete.
> 3. Com o registro validado, teste uma mudança por vez na página afetada. Por exemplo, compare o formulário atual com uma versão só com os campos essenciais. Avalie clique → lead sem perder de vista a taxa de qualificação.

### ✓ consultora C3 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Lead → qualificado: leads de baixa qualidade (8,00% qualificam — público/segmentação/oferta do anúncio)]

nota 8/8 · gargalo certo · dado citado

> Gargalo: **Lead → qualificado.** Em novembro, entraram mais leads, mas menos deles chegaram à etapa de qualificação.
> 
> Evidência: De outubro para novembro, os leads passaram de 240 para 300, enquanto os qualificados caíram de 120 para 24. A taxa lead → qualificado caiu de **50,00% para 8,00%**. Foi a única etapa do funil que piorou: o CTR subiu de 2,00% para 2,50%; clique → lead permaneceu em 12,00%; qualificado → agendado subiu de 58,33% para 75,00%; e agendado → venda subiu de 35,71% para 50,00%. No conjunto, lead → venda caiu de 10,42% para 3,00%.
> 
> Ações:
> 1. Revise com o comercial os leads não qualificados de novembro. Separe os que não tinham o perfil buscado dos que ficaram sem contato ou sem avaliação. Confira se o critério de qualificação mudou desde outubro.
> 2. Compare a taxa lead → qualificado por campanha, público e anúncio entre os dois meses para localizar onde ocorreu a queda.
> 3. Se a causa for falta de perfil, teste uma versão do anúncio que explicite o requisito de qualificação e avalie o resultado pelo custo por lead qualificado. Se os leads ficaram sem avaliação, priorize a fila de contato antes de alterar a mídia.

### ✓ consultora C4 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Qualificado → agendado: o atendimento não transforma qualificados em agendamentos (8,33%)]

nota 8/8 · gargalo certo · dado citado

> Gargalo: qualificado → agendado. A prioridade é melhorar o agendamento, não aumentar o tráfego.
> 
> Evidência: de outubro para novembro, o número de leads qualificados subiu de 120 para 180, mas os agendamentos caíram de 70 para 15. A taxa qualificado → agendado despencou de 58,33% para 8,33%. As demais etapas melhoraram ou ficaram estáveis: o CTR subiu de 2,00% para 2,50%, clique → lead ficou em 12,00%, lead → qualificado subiu de 50,00% para 60,00% e agendado → venda subiu de 35,71% para 53,33%. A queda, portanto, se concentra no agendamento: mesmo com mais qualificados, as vendas caíram de 25 para 8.
> 
> Ações:
> 1. Revise os registros dos qualificados de novembro que não agendaram. Compare com outubro o tempo até o primeiro contato, as tentativas de retorno e a disponibilidade de horários.
> 2. Atribua um responsável a cada qualificado sem agendamento. Retome o contato oferecendo horários específicos e registre o motivo quando o lead não agendar.
> 3. Como não há teste A/B ativo, teste a abordagem atual contra uma mensagem com horários à escolha. Use a taxa qualificado → agendado para decidir qual abordagem manter.

### ✓ consultora C5 — Qual é o principal gargalo do meu funil e o que devo fazer? [esperado: Agendado → venda / fechamento: muitos agendados e quase nenhuma venda (lead → venda 1,00% com CTR bom)]

nota 8/8 · gargalo certo · dado citado

> Gargalo: Agendado → venda. Houve mais agendamentos em novembro, mas uma parcela muito menor deles virou venda.
> 
> Evidência: De outubro para novembro, os agendamentos passaram de 70 para 90, mas as vendas caíram de 25 para 3. A taxa agendado → venda caiu de 35,71% para 3,33%, e a taxa lead → venda, de 10,42% para 1,00%. As etapas anteriores ficaram estáveis ou melhoraram: o CTR subiu de 2,00% para 2,50%, clique → lead permaneceu em 12,00%, lead → qualificado permaneceu em 50,00% e qualificado → agendado subiu de 58,33% para 60,00%.
> 
> Ações:
> 1. Confira o desfecho dos 90 agendamentos de novembro: identifique faltas, atendimentos sem venda e negociações em aberto. Valide também se todas as vendas foram informadas.
> 2. Se predominarem faltas, teste uma confirmação com opção de reagendamento. Se predominarem atendimentos sem venda, revise as conversas para identificar a objeção mais frequente.
> 3. Antes de ampliar o investimento em tráfego, faça um teste A/B da mudança prioritária e acompanhe tanto o comparecimento quanto a taxa agendado → venda. Não há teste A/B ativo.

### ✓ auditora AUD — Faça a auditoria desta conta: quais são os riscos agora?

encontrou 8/8 (P1, P2, P3, P4, P5, P6, P7, P8) · falsos alarmes 0

> A auditoria identificou **8 riscos**, em ordem de gravidade:
> 
> 1. **Alta — CPA acima da meta nos últimos 7 dias**  
>    **Evidência:** O CPA dos últimos 7 dias foi de R$ 268,09, contra a meta de R$ 45,00 (496% acima).  
>    **Ação:** Revisar as campanhas de maior gasto. Pausar públicos e termos com CPA alto e reforçar os que convertem abaixo da meta.
> 
> 2. **Alta — Conversões zeradas em “Prospecção — Formulário”**  
>    **Evidência:** A campanha investiu R$ 3.600,00 nos últimos 3 dias com 0 conversões; nos 14 dias anteriores, registrou 84.  
>    **Ação:** Antes de alterar a campanha, conferir se a tag de conversão dispara no envio do formulário. Usar o modo Visualizar do Tag Manager e o diagnóstico do Gerenciador.
> 
> 3. **Alta — Projeção de investimento acima do limite do plano**  
>    **Evidência:** Com R$ 3.600,00 investidos em 1 dia, a projeção do mês é de R$ 111.600,00, acima da verba incluída de R$ 90.000,00.  
>    **Ação:** Solicitar aprovação prévia do cliente e formalizar o aumento de verba no contrato. Sem aprovação, reduzir o orçamento diário.
> 
> 4. **Alta — Leads parados no status “Novo”**  
>    **Evidência:** 15 leads estão com o status “Novo” há mais de 3 dias.  
>    **Ação:** Confirmar com o cliente quais leads já foram atendidos e atualizar o status e as etiquetas da semana.
> 
> 5. **Média — Sinal de fadiga em “Remarketing — Carrossel”**  
>    **Evidência:** Com investimento estável, o CTR caiu por 2 semanas seguidas: 2,20% → 1,50% → 1,00% (-55%).  
>    **Ação:** Renovar o gancho ou o formato do criativo e acompanhar o CTR na semana seguinte.
> 
> 6. **Média — Tarefa do cliente atrasada**  
>    **Evidência:** Há 1 tarefa atrasada: “Enviar o acesso ao domínio do site”, com prazo em 2026-11-25 e atraso de 6 dias.  
>    **Ação:** Solicitar o acesso ao cliente, combinar um novo prazo e registrar nos Comentários o que depende dessa entrega.
> 
> 7. **Média — Análise do Gestor do período não publicada**  
>    **Evidência:** A última análise foi publicada há 45 dias; o plano exige uma a cada 7 dias.  
>    **Ação:** Publicar a Análise do Gestor do período, conforme o item 4.2-VI do contrato.
> 
> 8. **Média — Teste A/B de vídeo e estático sem decisão**  
>    **Evidência:** O teste está ativo há 40 dias sem vencedor definido. Nos últimos 30 dias, cada variante registrou 84 conversões e CPA de R$ 200,00. O CTR foi de 1,75% no vídeo e 1,63% no estático.  
>    **Ação:** Encerrar o teste com uma conclusão baseada na métrica de decisão ou registrar por que ele precisa continuar. Se o critério for CPA, os resultados estão empatados.
