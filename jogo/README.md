# Maré Alta

Jogo de tiro em primeira pessoa no navegador, numa vila colonial à beira-mar. Three.js, sem etapa de build.

Para rodar, sirva a pasta por HTTP e abra <http://localhost:8000> (o Three.js e as fontes vêm da internet):

    python3 -m http.server 8000 --directory jogo

- **Disputa 5v5**: você e quatro bots contra cinco bots. Plante ou desarme o Núcleo em A ou B; vence quem fizer 5 rodadas.
- **Sobrevivência**: ondas de robôs e o Colosso.
- **Treino**: alvos parados e todas as armas.

Não há partidas online. Nível, patente e skins ficam salvos só no navegador.

Regras, armas, agentes e skins ficam em `js/dados.js`.
