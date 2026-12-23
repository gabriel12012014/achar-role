# Catálogo de São Paulo

O catálogo da capital reúne shoppings e centros comerciais, parques, praças, museus, cinemas, cafés, restaurantes e bares. Na importação de 23/12/2026, 6.900 lugares tinham referência no OpenStreetMap e cinco vieram da seleção local anterior. Os totais podem mudar a cada atualização. A data e o tamanho do catálogo em uso aparecem em **Como funciona**.

## Origem e licença

Dados © [colaboradores do OpenStreetMap](https://www.openstreetmap.org/copyright/pt-BR). O [catálogo completo](../public/locais-osm.json.gz) está disponível sob a [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Mantenha a atribuição e o acesso à base ao redistribuí-la. O arquivo JSON compactado contém a licença, a data dos dados, as contagens por categoria e os lugares. O campo `osm`, quando presente, identifica o objeto no mapa.

## Importação e busca

Execute `npm run atualizar:osm` e reinicie o servidor para carregar a nova base. A opção `npm run atualizar:osm -- --se-necessario` pula a atualização quando os dados têm menos de 30 dias. O [importador](../scripts/atualizar-osm.ts) consulta a [área municipal](https://www.openstreetmap.org/relation/298285) pelo [Overpass](https://dev.overpass-api.de/overpass-doc/en/full_data/area.html). A base anterior fica preservada caso a resposta esteja incompleta, faltem distritos ou o número de locais de uma categoria caia mais de 25%.

- As [regras de seleção](../scripts/osm.ts) usam as etiquetas `shop=mall` e `shop=shopping_centre`, `leisure=park`, `place=square`, `tourism=museum` e os valores de `amenity` para cinemas, cafés, restaurantes, bares, pubs e cervejarias ao ar livre. Algumas galerias estão mapeadas como shoppings. Praças e largos identificados pelo nome ficam separados dos parques.
- O processamento filtra registros sem nome, de acesso privado ou marcados como fechados. A posição é a do ponto ou o centro aproximado do objeto. Os limites dos 96 distritos ajudam a excluir locais de outros municípios e a informar a região quando o endereço está incompleto.
- A [curadoria](../scripts/curadoria.json) preserva nomes e endereços revisados da seleção anterior e complementa o cadastro com cinco lugares. A importação compara nomes, categorias e distâncias para reduzir duplicatas e preservar filiais distintas.
- No GitHub Pages, o [navegador](../lib/browser-search.ts) lê os dados compactados. Na versão com Node, o [servidor](../lib/catalog.ts) lê o arquivo local. A busca e as sugestões de partida dispensam consultas ao Overpass. O cálculo de tempo usa a [rede de trilhos do projeto](trilhos.md).

## Referências de nomes e endereços

- O [guia do Metrô](https://www.metro.sp.gov.br/wp-content/uploads/2026/11/guia_do_passageiro_online.html) identifica shoppings integrados a estações. Também consultamos o [Complexo Tatuapé](https://www.complexotatuape.com.br/pt-BR/sobre), o [Pátio São Bento](https://patiosaobento.com.br/contato/), o [Shopping Metrô Santa Cruz](https://shoppingmetro.com.br/sobre-o-shopping/), o [Eldorado](https://www.shoppingeldorado.com.br/como-chegar/) e o [SP Market](https://www.shoppingspmarket.com.br/localizacao).
- A Prefeitura informa os acessos aos parques [Ecológico de Vila Prudente](https://prefeitura.sp.gov.br/meio_ambiente/w/parques/regiao_leste/143112), [Linear Ribeirão Oratório](https://prefeitura.sp.gov.br/web/meio_ambiente/w/parques/regiao_leste/225130), [Trianon](https://prefeitura.sp.gov.br/web/meio_ambiente/w/parques/regiao_centrooeste/5773) e [Augusta](https://prefeitura.sp.gov.br/web/meio_ambiente/w/parques/regiao_centrooeste/317881).
- Entre os espaços culturais consultados estão o [MASP](https://www.masp.org.br/visite), o [Museu de Arte Sacra](https://museuartesacra.org.br/contato/faq/), o [CineSesc](https://www.sescsp.org.br/unidades/cinesesc/) e o [Cinesala](https://www.cinesala.com.br/contato).
- Para alimentação, há referências da [Casa Bauducco no Metrô Tucuruvi](https://www.shoppingmetrotucuruvi.com.br/gastronomia/casa-bauducco), da [Casa do Porco](https://acasadoporco.com.br/) e do [Bar Original](https://baroriginal.com.br/).

## Limitações

A cobertura varia entre os bairros e depende das informações cadastradas na data da importação. A busca exige um trajeto para as duas pessoas e considera pontos a até 2,5 km em linha reta de uma estação. Por isso, o número de sugestões pode ser menor que o total de lugares da categoria. Horários, sessões, funcionamento, acessibilidade e entradas abertas exigem confirmação com o local. O acesso a pé pode exigir desvios, especialmente perto de rios e vias expressas.
