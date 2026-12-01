# Comparação de modelos por modo — C.A.S.S.I.E.

Um modelo "passa" no modo quando passou no critério em **todas** as rodadas em que rodou.

## assistente

| Modelo | Raciocínio | Rodadas aprovadas | Nota média | Custo médio/pergunta (US$) | Tempo médio (s) |
|---|---|---|---|---|---|
| gpt-6-luna | low | 2/5 | 7.5/8 | 0.00008 | 3.4 |
| gpt-6-luna | medium | 2/3 | 7.9/8 | 0.00010 | 2.0 |
| gpt-6.1-terra | low | 3/3 | 7.8/8 | 0.00073 | 4.2 |
| gpt-6.2-astra | low | 1/1 | 8.0/8 | 0.00678 | 5.3 |

**Recomendado:** gpt-6.1-terra (low) — o mais barato que passou em todas as rodadas.

## analista

| Modelo | Raciocínio | Rodadas aprovadas | Nota média | Custo médio/pergunta (US$) | Tempo médio (s) |
|---|---|---|---|---|---|
| gpt-6-luna | low | 3/3 | — | 0.00005 | 1.9 |
| gpt-6.1-terra | low | 3/3 | — | 0.00043 | 7.9 |
| gpt-6.2-astra | low | 1/1 | — | 0.01158 | 3.7 |

**Recomendado:** gpt-6-luna (low) — o mais barato que passou em todas as rodadas.

## consultora

| Modelo | Raciocínio | Rodadas aprovadas | Nota média | Custo médio/pergunta (US$) | Tempo médio (s) |
|---|---|---|---|---|---|
| gpt-6-luna | medium | 3/3 | 6.3/8 | 0.00021 | 4.0 |
| gpt-6.1-terra | medium | 3/3 | 5.6/8 | 0.00265 | 9.5 |
| gpt-6.2-astra | medium | 1/1 | 7.8/8 | 0.02221 | 10.1 |

**Recomendado:** gpt-6-luna (medium) — o mais barato que passou em todas as rodadas.

## auditora

| Modelo | Raciocínio | Rodadas aprovadas | Nota média | Custo médio/pergunta (US$) | Tempo médio (s) |
|---|---|---|---|---|---|
| gpt-6-luna | high | 3/3 | 8.0/8 | 0.00050 | 4.5 |
| gpt-6.1-terra | high | 3/3 | 8.0/8 | 0.00543 | 14.4 |
| gpt-6.2-astra | high | 1/1 | 8.0/8 | 0.04692 | 12.8 |

**Recomendado:** gpt-6-luna (high) — o mais barato que passou em todas as rodadas.
