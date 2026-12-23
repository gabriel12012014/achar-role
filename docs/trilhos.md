# Estimativas locais de transporte

Sem credenciais, o roteador em `lib/rail.ts` compara percursos de metrô, trem e monotrilho na rede de São Paulo. A base inclui 182 estações distintas das linhas 1 a 5, 7 a 13, 15 e 17. Algumas estações ficam em municípios vizinhos. A busca de rolês tem como foco a capital.

## Como o tempo é calculado

Cada parada de um serviço representa um ponto no grafo. A busca de Dijkstra avalia as opções de embarque e desembarque, contando os seguintes tempos.

- Na **caminhada**, a distância em linha reta recebe um fator de 1,25 para estimar desvios pelas ruas. Adotamos 4,5 km/h e um limite de 2,5 km em linha reta por acesso. Entre pontos próximos, o caminho inteiramente a pé também concorre. Se faltar estação acessível em uma das pontas, a função retorna `null`.
- Em cada **embarque**, o serviço tem uma espera estimada de 3 a 8 minutos em `lib/rail-data.ts`. A espera faz parte do tempo do trecho. Esses valores são hipóteses do modelo local.
- O **deslocamento** entre duas estações consecutivas separadas por `d` quilômetros leva, em minutos, `0,9 + 1,35 × d` no trem e `0,75 + 1,3 × d` no metrô ou monotrilho. O termo fixo representa a desaceleração, a parada e a partida.
- Nas **baldeações**, somamos 2 a 6 minutos a pé entre plataformas e a espera do novo embarque. A ligação Paulista–Consolação é explícita. As duas estações Lapa são distintas. A [extensão de Itapevi](https://trilhos.motiva.com.br/viamobilidade8e9/linha-8---diamante/itapevi/) e o [ramal de Washington Luís](https://www.metro.sp.gov.br/2026/06/30/governo-de-sp-entrega-estacao-washington-luis-e-amplia-operacao-transitoria-da-linha-17-ouro-do-metro/) têm embarques separados.

O resultado soma os minutos de caminhada e os minutos arredondados de cada trecho. Os tempos servem para comparar as opções. Confirme o itinerário antes de sair. O modelo local ignora ruas específicas, pontes, entradas de estações, horários, tarifas, interrupções e trânsito em tempo real. Também não calcula ônibus, serviços expressos ou trajetos acessíveis. A [Linha 17](https://www.metro.sp.gov.br/sua-viagem/horarios/) tem horários restritos. A Linha 6 ficou fora da estimativa pela [operação assistida limitada](https://www.linhauni.com.br/comunidade/linha-6-avanca-em-obras-testes-e-treinamentos-com-pausa-programada-da-operacao-assistida-em-dezembro-2834).

## Fontes dos dados

A base em `lib/rail-data.ts` foi adaptada em dezembro de 2026 das camadas de [estações de metrô](https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wfs?request=GetFeature&service=WFS&version=2.0.0&typeNames=geoportal:estacao_metro&outputFormat=application/json&srsName=EPSG:4326) e [estações de trem](https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wfs?request=GetFeature&service=WFS&version=2.0.0&typeNames=geoportal:estacao_trem&outputFormat=application/json&srsName=EPSG:4326) do **GeoSampa, Prefeitura de São Paulo**, com dados de origem do Metrô e da CPTM. A [licença municipal](https://prefeitura.sp.gov.br/web/licenciamento/w/licen%C3%A7a-para-uso-de-dados-do-geosampa) é a [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br). A base adaptada conserva essa licença.

Padronizamos nomes, removemos duplicatas, calculamos uma posição média para plataformas do mesmo complexo e arredondamos as coordenadas a cinco casas decimais. Organizamos as paradas conforme o [mapa da rede](https://www.metro.sp.gov.br/sua-viagem/mapa-da-rede/) e consultamos as relações do [Metrô](https://www.metro.sp.gov.br/sua-viagem/linhas-estacoes/), da [TIC Trens](https://www.tictrens.com.br/linha7-rubi), da [ViaMobilidade](https://trilhos.motiva.com.br/viamobilidade8e9/sobre/) e da [Trivia](https://www.triviatrens.com.br/linhas). A ordem dos serviços, as cores e os tempos de espera são parte da adaptação.

## Traçado no mapa

Os trechos em trilhos de `data/rail-shapes.json` foram adaptados das camadas de [linhas de metrô](https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wfs?request=GetFeature&service=WFS&version=2.0.0&typeNames=geoportal:linha_metro&outputFormat=application/json&srsName=EPSG:4326) e [linhas de trem](https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wfs?request=GetFeature&service=WFS&version=2.0.0&typeNames=geoportal:linha_trem&outputFormat=application/json&srsName=EPSG:4326) do GeoSampa, Prefeitura de São Paulo, sob [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br). A adaptação conserva essa licença.

Para atualizar a base, execute `npx tsx scripts/tracados.ts`. O gerador recorta as linhas entre estações consecutivas, ajusta as pontas ao centro de cada estação e simplifica as curvas com tolerância de 10 metros. Os dois sentidos de cada trecho compartilham o mesmo desenho. Quando as estações ficam a mais de 200 metros do eixo ou não há curva relevante, o mapa liga os pontos em linha reta. Esse desenho aproximado não muda o cálculo dos tempos.
