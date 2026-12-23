# Achar Rolê

**[Abrir o Achar Rolê no GitHub Pages](https://gabriel12012014.github.io/achar-role/)**

Escolha duas partidas em São Paulo e o tipo de lugar que vocês querem visitar. O app compara o tempo de viagem das duas pessoas até shoppings, parques, cafés, restaurantes, bares, cinemas, museus ou praças. No modo local, **Ver mais lugares** mostra mais cinco opções por vez. O limite de tempo e a ordenação se aplicam à lista inteira.

## Mapa dos trajetos

Após a busca, o mapa ocupa a tela e desenha os dois trajetos até a primeira sugestão. A pessoa 1 sai do marcador roxo e a pessoa 2 do laranja. A estrela indica o encontro. A animação dura cerca de 3,4 segundos para os dois percursos, independentemente do tempo de viagem. Com a preferência de movimento reduzido do sistema, os trajetos aparecem completos de imediato.

Use **Rever rotas** para repetir a animação. Toque em uma pessoa na legenda para ver só o trajeto dela e toque de novo para ver os dois. As setas alternam entre os lugares. **Ver opções** leva à lista, onde **Ver trajetos** mostra as linhas, baldeações e tempos. Selecione **Ver no mapa** para voltar ao mapa e acompanhar o desenho até o lugar escolhido.

No modo local, o [Leaflet](https://leafletjs.com/) desenha os [traçados aproximados dos trilhos](docs/trilhos.md#traçado-no-mapa) sobre o mapa do OpenStreetMap. O tracejado liga as pontas das caminhadas em linha reta. Confira ruas e travessias antes de sair. O navegador pede ao [serviço de mapas do OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) as imagens da região visível, sem enviar os textos das partidas. A lista e os itinerários continuam disponíveis se o mapa de fundo falhar.

## Site no GitHub Pages

O [fluxo de publicação](.github/workflows/pages.yml) testa e publica a pasta `out/` a cada envio para `main`. A origem do Pages em **Settings → Pages** é **GitHub Actions**. O fluxo também pode ser iniciado manualmente na aba **Actions**. Ele obtém o caminho do site da configuração do Pages.

A versão publicada usa os dados locais e calcula as viagens no navegador. Os textos digitados ficam no aparelho durante a busca. A primeira consulta baixa o catálogo e a base de ruas só é baixada se for preciso localizar um endereço. Quando você abre um trajeto no Google Maps, o navegador compartilha as coordenadas com o Maps. A integração opcional com APIs do Google exige a versão com servidor e fica desativada no Pages.

Para testar a versão estática na raiz de um servidor local, rode `npm ci`, `PAGES_BASE_PATH="" npm run build:pages` e `python3 -m http.server 8080 --bind 127.0.0.1 --directory out`. Abra [a prévia](http://127.0.0.1:8080/). O comando `npm run build:pages` sem essa variável usa o caminho `/achar-role`.

## Rodar no computador

Use Node.js 20.9 ou superior. No diretório do projeto, execute `npm ci` e depois `npm run dev`. Abra [o aplicativo local](http://127.0.0.1:3000). Os dados necessários ao modo local já estão no projeto.

Para testar o monotrilho, digite **Vila Madalena** e **São Mateus**, escolha **Shopping** e clique em **Encontrar rolês**. Abra **Ver trajetos** para conferir linhas e baldeações. Para testar endereços, use **Av. Paulista, 1578** e **Rua 25 de Março, 1000**. Clique na opção de transporte para definir o limite de tempo de cada pessoa.

## Critério de recomendação

A busca exige um percurso disponível para cada pessoa. A pontuação soma o maior tempo de viagem, 45% da diferença absoluta entre os dois tempos e 12% do tempo total de caminhada. Quanto menor o valor, melhor. Esses pesos são uma escolha inicial do projeto em [lib/local-search.ts](lib/local-search.ts). Uma viagem curta e equilibrada tende a aparecer primeiro. A interface também permite ordenar só pela diferença ou pela duração do trajeto mais longo. O limite de tempo vale para ambos.

## Modo local

- O [catálogo de locais](docs/locais.md) da capital usa uma cópia do OpenStreetMap sob licença ODbL. A busca funciona sem chave de API, inclusive para sugerir lugares pelo nome nos campos de partida. Se houver várias filiais, escolha pelo endereço.
- A [rede de trilhos](docs/trilhos.md) inclui metrô, trem e monotrilho. O cálculo considera as estações, caminhadas, baldeações e esperas médias. Não consulta horários, atrasos ou interrupções. O acesso a cada ponta da rede é limitado a 2,5 km em linha reta. O cálculo do trecho a pé é aproximado e pode ignorar barreiras como rios e vias expressas.
- A [base de ruas](data/ruas.json.gz) usa a camada **Logradouro** do [GeoSampa, Prefeitura de São Paulo](https://geosampa.prefeitura.sp.gov.br/). A adaptação mantém a [licença CC BY-SA 4.0](https://prefeitura.sp.gov.br/web/licenciamento/w/licen%C3%A7a-para-uso-de-dados-do-geosampa). O gerador normaliza os nomes e agrupa os intervalos de numeração com o centro aproximado de cada trecho. O resultado não representa a porta do imóvel. Se a numeração estiver ausente ou houver endereços homônimos distantes, tente a estação mais próxima.
- Para atualizar os trechos, use Python 3.10 ou posterior com `pyproj` instalado e `curl`. Execute `python3 scripts/ruas.py`. Isso baixa a camada municipal via WFS e substitui o arquivo compactado. A aplicação em si só precisa do Node.js.

### Atualizar os lugares do OpenStreetMap

Com acesso à internet, execute `npm run atualizar:osm` e reinicie o servidor. Para verificar antes se a base tem pelo menos 30 dias, execute `npm run atualizar:osm -- --se-necessario`. Não há atualização agendada por padrão. A rotina consulta o Overpass e valida a nova base antes de substituir [o arquivo local](public/locais-osm.json.gz). Os dados das ruas e da rede de trilhos são mantidos separadamente.

Para atualizar o site, inclua a nova versão de `public/locais-osm.json.gz` no commit e envie para `main`.

## Modo Google Maps opcional

1. Para testes, obtenha uma [Maps Demo Key](https://developers.google.com/maps/demo-key?hl=pt-br). Para uso em produção, configure as APIs Geocoding v4, Places (New) e Routes com faturamento e cotas adequadas ao seu projeto.
2. Crie `.env.local` com base em [.env.example](.env.example), preencha `GOOGLE_MAPS_API_KEY` e reinicie o servidor. O valor fica no servidor. Para voltar ao modo local, deixe a variável vazia e reinicie.
3. A configuração de viagem permite priorizar trilhos, usar só trilhos com caminhada ou permitir todo transporte público. O Google pode sugerir ônibus mesmo ao [priorizar trilhos](https://developers.google.com/maps/documentation/routes/transit-route?hl=pt-br). Em **Só trilhos**, o app verifica as etapas e descarta alternativas com ônibus e meios desconhecidos.
4. Para exibir [rotas do Google no mapa](https://developers.google.com/maps/documentation/routes/policies), habilite a Maps JavaScript API e defina `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` antes do build. Use uma [chave separada, restrita à API e aos domínios do app](https://developers.google.com/maps/api-security-best-practices). Para produção, defina também `NEXT_PUBLIC_GOOGLE_MAP_ID` com seu [ID de mapa JavaScript](https://developers.google.com/maps/documentation/javascript/advanced-markers/start). O app usa `DEMO_MAP_ID` em testes. Sem a chave de navegador, o modo Google continua exibindo os itinerários e os links externos.

As partidas reconhecidas como estações usam a base local. Cada endereço restante gera uma consulta de geocodificação. O servidor faz uma busca por categoria com [Nearby Search](https://developers.google.com/maps/documentation/places/web-service/nearby-search?hl=pt-br) na região do ponto médio, estima quais dos até 20 locais valem comparar e consulta no máximo cinco destinos para cada pessoa. São até dez chamadas de Compute Routes por busca, com saída imediata. Apenas os tempos obtidos do Google entram na lista final desse modo. Confira a [tabela de preços](https://developers.google.com/maps/billing-and-pricing/pricing?hl=pt-br) e limite as cotas antes de expor o serviço à internet.

Na versão com servidor, as partidas são enviadas por POST ao app. No modo Google, as consultas compartilham os endereços ou coordenadas necessários com o Google. Não há banco de histórico de buscas. Ao abrir um trajeto no Google Maps, o navegador envia as coordenadas ao Maps e o trajeto pode ser recalculado.

## Verificações

- `npm test` executa os testes de importação, catálogo, rotas, endereços e busca. Os testes do Google simulam as respostas HTTP.
- `npm run typecheck` confere os tipos.
- `npm run build` gera a aplicação e `npm start` executa essa versão localmente.

A [ilustração](public/sao-paulo.png) foi criada para o projeto. O [registro de geração](docs/arte.md) inclui o prompt usado no ImageGen.
