# DRN 5v5

Jogo de tiro em primeira pessoa no navegador, com lobby, agentes, armas e poderes. São três mapas: Distrito (bairro colorido no fim da tarde, o padrão), Cidade Alta (favela no morro) e Vila Maré Alta; a troca é no cartão do mapa, no lobby. Three.js, sem etapa de build.

Para rodar, sirva a pasta por HTTP e abra <http://localhost:8000> (o Three.js e as fontes vêm da internet):

    python3 -m http.server 8000 --directory jogo

- **Competitivo**: você e quatro bots contra cinco bots. Plante ou desarme o Núcleo em A ou B; vence quem fizer 5 rodadas.
- **Sobrevivência**: ondas de invasores e o Colosso.
- **Treinamento**: alvos parados e todas as armas.

Não há partidas online. Nível, patente, skins e a escolha dos bots ficam salvos só no navegador.

- **Painel ADM** (tecla O, ou pelo menu): vida e munição infinitas, voar, congelar rivais, liberar skins, trocar o nome dos agentes etc. Vale só no próprio navegador; partida com ele não conta XP nem patente. Código em `js/admin.js`.

- Regras, armas, agentes, skins de arma e trajes: `js/dados.js`. Estampas animadas: `js/estampas.js`.
- Sons: `js/audio.js`, todos sintetizados no próprio jogo.
- Mapas (pontos, rotas dos bots, luz): `js/mapas.js`; cenários em `js/favela.js` e `js/vila.js`, com peças comuns em `js/cenario.js` e o que se mexe (pipas, pássaros, fumaça) em `js/vida.js`.
- Texturas (`texturas/`): geradas por `ferramentas/texturas.py`.
- Corpo dos agentes (`modelos/`): modelo "Vanguard" da Mixamo (Adobe), tirado dos exemplos do three.js e separado por `ferramentas/separar_modelo.py`. As proporções, as cores e o equipamento são aplicados no jogo.

## Mapa Distrito e luz

- `js/distrito.js`: mapa padrão, bairro colorido no fim da tarde.
- `js/luminarias.js`: soma as lâmpadas do mapa em uma grade 3D no carregamento.
- `js/particulas.js` e `js/efeitos.js`: fogo, fumaça, faíscas e raios.
