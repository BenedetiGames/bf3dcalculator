# BF3DCALCULATOR

Custo, preço, estoque e vendas para impressão 3D (BF3D Lab).
Site estático (GitHub Pages) + banco, login e fotos no Supabase. Sem servidor próprio.

- **Catálogo** com fotos, custo por unidade, preço sugerido por canal (Shopee, TikTok Shop, venda direta) e margem.
- **Estoque** de filamentos e consumíveis (bico, graxa, lubrificante, cola…). O preço por kg é a média ponderada do que você pagou em cada compra. Consumíveis entram no custo por hora ou por peça.
- **Vendas** com o custo e as taxas congelados no dia da venda, para o lucro real não mudar depois.
- Instalável no celular e no computador (PWA).

## Colocar no ar

### 1. Criar o projeto no Supabase
1. Em supabase.com, crie um projeto novo (nome sugerido: `bf3d`). Guarde a senha do banco, mas não a use no app.
2. **SQL Editor → New query**: cole todo o conteúdo de `supabase/schema.sql` e clique em **Run**. Isso cria as tabelas, as regras de segurança (cada usuário só vê os próprios dados) e o bucket privado `photos`.
3. **Authentication → Providers → Email**: deixe o login por e-mail ligado e **desligue "Allow new users to sign up"** (só você entra).
4. **Authentication → Users → Add user → Create new user**: seu e-mail e uma senha forte, com **Auto Confirm User** marcado.

### 2. Carregar os 35 itens que já foram calculados (opcional, uma vez)
No **SQL Editor**, rode `supabase/seed.sql`. Ele cadastra o PLA (R$ 110/kg) e os 35 itens no seu usuário. Se rodar de novo, ele avisa e não duplica.

### 3. Conectar o site ao Supabase
Em **Project Settings → API**, copie a **Project URL** e a chave **anon / publishable** e coloque em `config.js`:

```js
window.BF3D_CONFIG = { url: 'https://xxxx.supabase.co', key: 'sua-chave-anon' };
```

A chave anon é pública por desenho; quem protege os dados são as regras do banco (RLS). **Nunca** coloque a chave `service_role` nem a senha do banco no repositório.

### 4. Publicar no GitHub Pages
No repositório: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**. Em um minuto o site abre em `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.

### 5. Instalar como aplicativo
Abra o endereço no Chrome ou Edge e use **Instalar** na barra de endereços. No iPhone: Compartilhar → Adicionar à Tela de Início.

## Como usar
1. **Estoque → Novo filamento**: cadastre PLA, PETG etc. e a primeira compra (quantidade em kg e valor total pago). Cada nova compra (dentro do item) atualiza a média do kg.
2. **Estoque → Novo consumível**: informe quanto dura uma unidade. Ex.: bico R$ 30 que dura 300 horas = R$ 0,10 por hora, somado ao custo de todos os itens. Cola instantânea que rende 150 peças vira um custo por peça, usado nos itens que você escolher.
3. **Catálogo → Novo item**: filamento, peso e tempo da placa, peças por placa, componentes. O custo e o preço por canal aparecem na hora. Adicione até 4 fotos.
4. **Vendas**: registre o que vendeu. O lucro líquido aparece no Catálogo.
5. **Ajustes**: energia, margens, falhas, embalagem e as faixas de taxa de cada canal. Confira as taxas no painel do vendedor, porque elas mudam.

## Como o custo é calculado
```
custo por unidade =
    peso / peças × R$/kg do filamento
  + horas / peças × (energia + consumíveis por hora + outros desgastes)
  + falhas % sobre os três acima
  + componentes + embalagem + mão de obra
  + consumíveis por peça
preço = (custo + taxa fixa) / (1 − comissão − margem)     margem = lucro / preço
```
A faixa de taxa depende do preço final, então o app resolve faixa por faixa e salta para a próxima quando necessário.

## Segurança
- Login com e-mail e senha; cadastro público desligado.
- Todas as tabelas com RLS: `user_id = auth.uid()`.
- Fotos num bucket privado, em pastas por usuário, abertas por link assinado de 1 hora.
- A chave anon no `config.js` não dá acesso a nada sem login.

## Se algo não funcionar
Em **Ajustes → Testar conexão** o app verifica o login, cada tabela e o bucket de fotos e diz o que falta (geralmente o `schema.sql` não foi rodado).

## Desenvolvimento
```
node test/calc.test.js      # regras de custo, preço e estoque
python3 test/e2e.py         # interface no navegador, em modo demonstração (playwright)
python3 -m http.server      # abrir sem config.js = modo demonstração, dados só no navegador
```
Arquivos: `calc.js` (regras puras), `data.js` (Supabase e modo demonstração), `app.js` (interface), `supabase/` (SQL).
