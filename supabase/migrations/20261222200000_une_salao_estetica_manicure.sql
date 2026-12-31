-- Salão, estética e manicure viram um sistema só ("salao").
-- Não apaga nem troca o valor de nenhum sistema: quem já é "estetica" ou "manicure" continua assim e o código trata os três como iguais.
-- Pode rodar mais de uma vez. Rodar depois de restaurante.sql.

update public.niches set
  name = 'Salão, estética e manicure',
  icon = '💇‍♀️',
  description = 'Um sistema só, que serve para salão de beleza, clínica de estética, manicure, sobrancelha e cílios. Agenda, ficha de anamnese, fotos de antes e depois, sessões e pacotes.',
  defaults = '{"color":"#be185d","tagline":"Beleza com hora marcada.","first_pro":"Profissional 1","pro_label":"Profissional",
   "services":[{"name":"Corte feminino","duration":60,"price":8000,"sort":1},{"name":"Escova","duration":45,"price":5000,"sort":2},{"name":"Hidratação","duration":45,"price":7000,"sort":3},{"name":"Coloração","duration":120,"price":18000,"sort":4},
     {"name":"Mão","duration":45,"price":3500,"sort":5},{"name":"Pé e mão","duration":90,"price":7000,"sort":6},{"name":"Design de sobrancelha","duration":30,"price":4000,"sort":7},
     {"name":"Limpeza de pele","duration":60,"price":15000,"sort":8},{"name":"Drenagem linfática","duration":60,"price":12000,"sort":9},{"name":"Massagem modeladora","duration":60,"price":13000,"sort":10}],
   "plans":[{"name":"Escova toda semana","description":"4 escovas por mês","price":15900,"benefits":["4 escovas no mês","Agendamento prioritário"]},
     {"name":"Unhas sempre feitas","description":"Pé e mão a cada 15 dias","price":12900,"benefits":["2x pé e mão no mês"]},
     {"name":"Pacote Bem-estar","description":"4 sessões por mês","price":39900,"benefits":["4 sessões de drenagem ou massagem","1 limpeza de pele por trimestre"]}]}'::jsonb
where slug = 'salao';

-- Os antigos somem da escolha de nicho, mas seguem existindo para os sistemas já criados, com o mesmo nome na tela.
update public.niches set active = false, name = 'Salão, estética e manicure', icon = '💇‍♀️'
where slug in ('estetica', 'manicure');
