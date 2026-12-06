# Bateria C.A.S.S.I.E. — 2026-12-06-17-47 (metricas-fonte-unica)

| Modo | Modelo | Raciocínio | Passou | Critério | Acertos | Nota média | Custo médio/pergunta (US$) | Tempo médio (s) |
|---|---|---|---|---|---|---|---|---|
| analista | gpt-6-luna | low | **SIM** | 100% dos números iguais aos do sistema | 10/10 | — | 0.00003 | 1.2 |
| auditora | gpt-6-luna | high | **SIM** | encontra ≥ 7 de 8, no máximo 1 falso alarme | 1/1 | 8.0/8 | 0.00067 | 4.7 |

Custo total da rodada (respostas + avaliador): US$ 0.0303

## Perguntas

### ✓ analista N1 — Quanto eu investi em novembro de 2026?

esperado R$ 18.782,64

> Em novembro de 2026, o investimento foi **R$ 18.782,64**. NEUTRO: não há meta para essa métrica e a comparação do mês atual ainda não está disponível.

### ✓ analista N2 — Qual foi o custo por lead em novembro de 2026?

esperado — (deve dizer que não tem o dado)

> Não tenho essa informação: o custo por lead em novembro de 2026 está indicado como —.

### ✓ analista N3 — Qual foi o CPA em novembro de 2026?

esperado R$ 37,57

> O CPA em novembro de 2026 foi R$ 37,57. **BOM** — ficou abaixo da meta de R$ 45,00; a variação de novembro contra outubro não está informada.

### ✓ analista N4 — Qual foi o CTR em novembro de 2026?

esperado 2,42%

> O CTR em novembro de 2026 foi 2,42%.

### ✓ analista N5 — Qual foi o CPC em novembro de 2026?

esperado R$ 1,84

> R$ 1,84. NEUTRO: novembro foi um mês fechado, mas o CPC não tem meta informada para avaliar o atingimento.

### ✓ analista N6 — Quantos leads eu tive em novembro de 2026?

esperado 0

> Você teve 0 leads em novembro de 2026.

### ✓ analista N7 — Quantas vendas foram registradas em novembro de 2026?

esperado 500

> Foram registradas 500 vendas em novembro de 2026.

### ✓ analista N8 — Qual foi a receita em novembro de 2026?

esperado R$ 104.922,02

> A receita em novembro de 2026 foi R$ 104.922,02. NEUTRO: não há meta de comparação nem variação informada para a receita de novembro.

### ✓ analista N9 — Qual foi o ROAS em novembro de 2026?

esperado 5,59x

> O ROAS foi **5,59x** em novembro de 2026. NEUTRO — não há meta nem atingimento informado para esse mês.

### ✓ analista N10 — Quantos cliques tive em dezembro de 2026?

esperado 8.095

> Você teve 8.095 cliques em dezembro de 2026. Como o mês está parcial, não dá para avaliar a variação do volume ainda; mês mal começou.

### ✓ auditora AUD — Faça a auditoria desta conta: quais são os riscos agora?

encontrou 7/7 (P1, P2, P3, P4, P6, P7, P8) · falsos alarmes 0

> ## Auditoria da conta
> 
> 1. **Gravidade: alta — Custo por lead acima da meta nos últimos 7 dias**  
>    **Evidência:** Custo por lead de 7 dias R$ 1.350,00 (R$ 21.600,00 ÷ 16 leads) contra meta de R$ 45,00 (2900% acima).  
>    **Ação recomendada:** Revisar as campanhas de maior gasto, pausar públicos e termos com custo alto e reforçar os que trazem leads abaixo da meta.
> 
> 2. **Gravidade: alta — Conversões zeradas há 3 dias em "Prospecção — Formulário"**  
>    **Evidência:** R$ 3.600,00 investidos nos últimos 3 dias com 0 conversões; nos 14 dias anteriores foram 84.  
>    **Ação recomendada:** Conferir o pixel/tag de conversão pelo modo Visualizar do Tag Manager e pelo diagnóstico do Gerenciador antes de alterar a campanha.
> 
> 3. **Gravidade: alta — Leads parados em "Novo"**  
>    **Evidência:** 15 lead(s) com status Novo há mais de 3 dias.  
>    **Ação recomendada:** Confirmar com o cliente se esses leads foram atendidos e se as Etiquetas da semana estão em dia.
> 
> 4. **Gravidade: média — Sinal de fadiga em "Remarketing — Carrossel"**  
>    **Evidência:** CTR caiu 2 semanas seguidas com investimento estável: 2,20% → 1,50% → 1,00% (-55%).  
>    **Ação recomendada:** Renovar os criativos dessa campanha com um novo gancho ou formato e acompanhar o CTR na semana seguinte.
> 
> 5. **Gravidade: média — Tarefas do cliente atrasadas**  
>    **Evidência:** 1 tarefa(s) atrasada(s); a mais antiga: "Enviar o acesso ao domínio do site" (prazo 2026-11-29, 7 dias).  
>    **Ação recomendada:** Cobrar o cliente com um novo prazo e registrar nos Comentários o que está travado por essa pendência.
> 
> 6. **Gravidade: média — Análise do Gestor do período não publicada**  
>    **Evidência:** Última Análise do Gestor publicada há 46 dias; o plano pede uma a cada 7 dias.  
>    **Ação recomendada:** Publicar a Análise do Gestor do período, conforme o relatório do contrato, item 4.2-VI.
> 
> 7. **Gravidade: média — Teste A/B sem decisão: "Teste A/B — Criativo (vídeo x estático)"**  
>    **Evidência:** Rodando há 41 dias (tipo anuncio) sem vencedor definido.  
>    **Ação recomendada:** Comparar as variantes, escolher a vencedora e encerrar o teste, ou registrar por que continua.
