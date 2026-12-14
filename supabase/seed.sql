-- Dados opcionais de demonstração: não representam informações reais da empresa.
insert into public.store_settings(store_name,description)
-- select 'PetSmart','Produtos e serviços para o bem-estar do seu pet.'
select 'PetSmart','Produtos e serviços para o bem-estar do seu pet.'
where not exists(select 1 from public.store_settings);
insert into public.categories(name,category_type,sort_order) values ('Higiene','servico',1),('Alimentação','produto',2),('Acessórios','produto',3) on conflict(name) do nothing;
-- Horários, preços, equipe, contatos e produtos são configurados pelo administrador.
