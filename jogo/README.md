# DRN 5v5

Jogo de tiro em primeira pessoa no navegador, com lobby, agentes, armas e poderes. São dois mapas: Cidade Alta (favela no morro) e Vila Maré Alta; a troca é no cartão do mapa, no lobby. Three.js, sem etapa de build.

Para rodar, sirva a pasta por HTTP e abra <http://localhost:8000> (o Three.js e as fontes vêm da internet):

    python3 -m http.server 8000 --directory jogo

- **Competitivo**: você e quatro bots contra cinco bots. Plante ou desarme o Núcleo em A ou B; vence quem fizer 5 rodadas.
- **Sobrevivência**: ondas de invasores e o Colosso.
- **Treinamento**: alvos parados e todas as armas.

Não há partidas online. Nível, patente, skins e a escolha dos bots ficam salvos só no navegador.

- Regras, armas, agentes e skins: `js/dados.js`.
- Mapas (pontos, rotas dos bots, luz): `js/mapas.js`; cenários em `js/favela.js` e `js/vila.js`, com peças comuns em `js/cenario.js`.
- Texturas (`texturas/`): geradas por `ferramentas/texturas.py`.
- Corpo dos agentes (`modelos/`): modelo "Vanguard" da Mixamo (Adobe), tirado dos exemplos do three.js e separado por `ferramentas/separar_modelo.py`. As cores e o equipamento são aplicados no jogo.
