# vrp_battleroyale: Battle Royale para FiveM (base vRPex)

Resource completo de Battle Royale PvP para servidores vRPex.

## O que tem

| Sistema | Como funciona |
|---|---|
| **Fila / Lobby** | `F7` ou `/br` abre o lobby (abas Jogar, Caixas, Skins, Ranking). Com o mínimo de jogadores na fila, começa uma contagem. |
| **Avião + paraquedas** | Cada partida tem uma rota aleatória passando pelo centro do mapa. O jogador gira a câmera com o mouse, salta com `E` e cai de paraquedas. O paraquedas abre sozinho se o jogador esquecer, e quem não pular é ejetado no fim da rota. |
| **Zona** | 7 fases configuráveis (espera, fechamento, raio, dano). Cilindro azul no mundo, próximo círculo em branco, blips no mapa e efeito visual quando o jogador está fora. |
| **Loot no chão** | Armas, munição por tipo, bandagem, kit médico e colete, espalhados pelos POIs com peso por raridade. O prop só aparece perto do jogador e o chão de cada item é calculado no cliente. Pega com `E`. |
| **Consumíveis** | `5` bandagem, `6` kit médico, `7` colete. Cada um tem animação e barra de progresso, e `X` cancela (o item volta). |
| **Airdrops** | Caem em horários definidos dentro da zona, de paraquedas, com sinalizador vermelho, e trazem armas míticas. |
| **Veículos na hora certa** | Cada spawn tem `spawnAt` (segundos após o início). Os veículos são criados no servidor (OneSync), ficam no bucket da partida e ganham um blip temporário. |
| **Espectador** | Quem morre assiste quem o matou e troca de jogador com `←` `→`. `F7` volta ao lobby. |
| **HUD** | Vivos, kills, timer e fase da zona, bússola, killfeed, vida, colete, munição, consumíveis, telas de vitória e eliminação. |
| **Caixas de skins** | Roleta animada no estilo CS. As skins são tints e componentes reais do GTA (Yusuf, Lowrider, Ouro, Platina...). A raridade define a chance, skin repetida devolve coins e você equipa por arma. |
| **BR Coins** | Ganhas por kill, vitória, top 5, top 10 e participação. Servem para abrir caixas. |
| **Painel admin** | `/bradmin`: iniciar, encerrar, pular zona, airdrop, todos na fila, anúncio, ir, trazer, curar, eliminar, tirar da partida, dar coins, **salvar pontos de loot e spawns de veículo na sua posição** (gravados no banco) e copiar coords. |
| **Ranking** | Top 15 por vitórias e kills. |

## Instalação

1. Copie `vrp_battleroyale` para a pasta `resources`.
2. Importe `vrp_battleroyale/sql/battleroyale.sql` no banco.
3. No `server.cfg` (depois de `oxmysql` e `vrp`):
   ```
   ensure vrp_battleroyale
   ```
4. OneSync precisa estar ligado (`set onesync on`).
5. A permissão do painel é `admin.permissao` (troque em `Config.AdminPerm`).

## Comandos

| Comando / Tecla | Ação |
|---|---|
| `F7` / `/br` | Abre o lobby. Morto, volta ao lobby |
| `/sairbr` | Abandona a partida |
| `E` | Saltar do avião / pegar loot |
| `5` `6` `7` | Bandagem / kit médico / colete |
| `/bradmin` | Painel admin |

Cada jogador pode trocar as teclas em *Configurações > Teclas > FiveM*.

## Configuração (`config.lua`)

- `Config.Map`: centro e raio do mapa (padrão: Sandy Shores, Grapeseed e Harmony).
- `Config.ZonePhases`: tempos e dano de cada fase.
- `Config.LootPOIs` / `Config.LootTable`: onde e o que aparece.
- `Config.Vehicles`: modelo, posição e `spawnAt`.
- `Config.Airdrops`: em que segundo cada airdrop cai.
- `Config.Skins` / `Config.Crates` / `Config.Rarities`: skins, caixas e chances.
- `Config.Rewards`: coins por kill, vitória e colocação.

> As coordenadas de loot e veículos do config são aproximadas. Entre no mapa, use o painel admin (*Salvar ponto de loot aqui* / *Salvar spawn de veículo aqui*) e ajuste ao seu gosto. O que você salvar vai para o banco e entra nas próximas partidas.

## Observações

- A partida roda no routing bucket `777`, então quem está no lobby não vê nem interfere.
- Em algumas bases vRPex o jogador entra em "coma" com 101 de vida. O script trata isso como morte dentro da partida. Se o seu script de morte abrir a tela de coma por cima, ignore-o quando o jogador estiver no bucket da partida.
- Se o seu anticheat remove armas que não vieram do vRP, use `Config.UseVRPWeapons = true`.
