# BF3DCALCULATOR

Calculadora de custo, preço e orçamento para impressão 3D (BF3D Lab).
Uma página só (`index.html`), sem login e sem banco: os ajustes ficam salvos no navegador.

## O que faz
- **Custo por peça**: filamento, máquina e energia, desgaste, falhas, componentes, embalagem e acabamento.
- **Preço sugerido** por canal (venda direta, Shopee, TikTok Shop) nas duas margens, já com as taxas de cada faixa de preço.
- **Orçamento** para venda direta: quantidade × preço, custo e lucro total, quantas placas e horas de impressão, quanto filamento.
  Botões para copiar o texto ou mandar direto no WhatsApp.

## Como usar
1. Abra **Ajustes** uma vez e confira o preço do filamento, a energia por hora, as margens e as taxas dos canais.
2. Preencha a peça com os números do fatiador: peso e tempo da placa inteira e quantas peças cabem nela.
3. Escolha a quantidade e o preço (uma das margens ou o seu valor) e copie o orçamento.

## Como o custo é calculado
```
custo por peça =
    peso / peças × R$/kg
  + horas / peças × (máquina e energia + desgaste)
  + falhas % sobre os três acima
  + componentes + embalagem + minutos de acabamento × sua hora
preço = (custo + taxa fixa) / (1 − comissão − margem)     margem = lucro / preço
```
A faixa de taxa depende do preço final, então a conta tenta faixa por faixa e pula para a próxima quando necessário.

## Publicação
GitHub Pages, branch `main`, pasta raiz. Para instalar como aplicativo: Chrome ou Edge → menu → Instalar.

A versão anterior (catálogo, estoque e vendas com Supabase) está no histórico do Git, no commit `ca0d5df`.
