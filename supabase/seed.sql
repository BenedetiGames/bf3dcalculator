-- =====================================================================
-- BF3DCALCULATOR · carga inicial dos seus itens
-- Rode UMA vez, depois de criar seu usuário em Authentication > Users e de ter rodado o schema.sql.
-- Cria o filamento PLA (R$ 110/kg, o valor usado nas suas contas) e 35 produtos.
-- Os itens sem peso e tempo aparecem no app como "falta custo" até você preencher.
-- =====================================================================
do $$
declare
  uid uuid;
  mat uuid;
begin
  select id into uid from auth.users order by created_at limit 1;
  if uid is null then
    raise exception 'Crie seu usuário em Authentication > Users antes de rodar este arquivo.';
  end if;
  if exists (select 1 from public.products where user_id = uid) then
    raise exception 'Já existem produtos cadastrados. Para evitar duplicar, nada foi inserido.';
  end if;

  insert into public.inventory_items (user_id, kind, name, unit, price_mode, manual_price, notes)
  values (uid, 'filamento', 'PLA', 'kg', 'media', 110, 'Valor inicial de R$ 110/kg usado nas contas. Ao registrar compras, o preço passa a ser a média do que você pagou.')
  returning id into mat;

  insert into public.products
    (user_id, material_id, name, category, notes, weight_g, time_h, time_m, per_plate, components, price, channel_id)
  values
    (uid, mat, 'Chaveiro', 'Chaveiros', 'Placa com 16 unidades: 22 g e 1h18. Componente do chaveiro a R$ 0,40 por unidade.', 22, 1, 18, 16, 0.4, 4.5, 'direta'),
    (uid, mat, 'Suporte de celular', 'Suportes', 'Placa com 4 unidades: 88,45 g e 2h18. Venda particular a R$ 25,00.', 88.45, 2, 18, 4, 0, 25, 'direta'),
    (uid, mat, 'Suporte Guitarra', 'Suportes', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 37.53, 'direta'),
    (uid, mat, 'Abridor de Latas', 'Cozinha', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 22.2, 'direta'),
    (uid, mat, 'Pote Comida Cachorro (completo)', 'Pet', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 177.3, 'direta'),
    (uid, mat, 'Porta Sachês Pet', 'Pet', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 158.91, 'direta'),
    (uid, mat, 'Dispenser Cata Cocô Pet', 'Pet', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 37.95, 'direta'),
    (uid, mat, 'Topo de Bolo Personalizado', 'Festas', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 100.0, 'direta'),
    (uid, mat, 'Suporte Frascos (4 slots)', 'Suportes', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 39.9, 'direta'),
    (uid, mat, 'Suporte Frascos (7 slots)', 'Suportes', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 44.9, 'direta'),
    (uid, mat, 'Case Transporte Frascos/Seringas', 'Organização', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 134.87, 'direta'),
    (uid, mat, 'Luminária Porsche Escapamento', 'Luminárias', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 257.57, 'direta'),
    (uid, mat, 'Cachorro Balão (Zapper)', 'Decoração', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 51.09, 'direta'),
    (uid, mat, '964 Turbo', 'Miniaturas', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 60.75, 'direta'),
    (uid, mat, 'GT3RS Decoração', 'Miniaturas', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 62.04, 'direta'),
    (uid, mat, 'Evo 10', 'Miniaturas', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 60.0, 'direta'),
    (uid, mat, 'Suporte Controle PS5', 'Suportes', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 126.57, 'direta'),
    (uid, mat, 'Suporte Headset e Controle', 'Suportes', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 65.23, 'direta'),
    (uid, mat, 'Inserto Taurus TS9', 'Outros', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 69.3, 'direta'),
    (uid, mat, 'Abóbora Mickey (decorativa)', 'Decoração', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 149.2, 'direta'),
    (uid, mat, 'Caixa de Relógio', 'Organização', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 127.66, 'direta'),
    (uid, mat, 'Suporte Celular Dragão', 'Suportes', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 33.0, 'direta'),
    (uid, mat, 'Fiat 147', 'Miniaturas', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 32.02, 'direta'),
    (uid, mat, 'Troféu Legendários', 'Decoração', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 44.72, 'direta'),
    (uid, mat, 'Abajur Cogumelo', 'Luminárias', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 130.0, 'direta'),
    (uid, mat, 'Abajur Mickey Abóbora', 'Luminárias', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 130.0, 'direta'),
    (uid, mat, 'Abajur Geométrico', 'Luminárias', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 130.0, 'direta'),
    (uid, mat, 'Conjunto Cortadores (5 raças)', 'Cortadores', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 51.8, 'direta'),
    (uid, mat, 'Cortador de Biscoito (Osso)', 'Cortadores', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 23.23, 'direta'),
    (uid, mat, 'Kit 3 Cortadores de Biscoito', 'Cortadores', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 45.0, 'direta'),
    (uid, mat, 'Porta Guardanapo Folha', 'Cozinha', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 45.02, 'direta'),
    (uid, mat, 'Porta Sabonetes Mickey (v1)', 'Banheiro', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 60.0, 'direta'),
    (uid, mat, 'Porta Sabonetes Mickey (v2)', 'Banheiro', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 145.25, 'direta'),
    (uid, mat, 'Luminária Cabeça de Cavalo', 'Luminárias', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 179.27, 'direta'),
    (uid, mat, 'Chaveiro Viva Beauty (avulso)', 'Chaveiros', 'Preço vindo da lista de cálculos anteriores. Falta cadastrar peso, tempo e peças por placa para calcular o custo.', 0, 0, 0, 1, 0, 22.06, 'direta');
end $$;
