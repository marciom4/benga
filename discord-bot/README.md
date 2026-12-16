# Bot de Discord + Painel Web

Bot completo para Discord com site e painel de administração web. O bot e o painel rodam **no mesmo processo** e compartilham o mesmo cliente do Discord e o mesmo banco de dados: o que você muda no painel vale na hora no bot, e o que acontece no Discord aparece no painel em tempo real (Socket.IO).

Se quiser hospedar os dois separados (por exemplo, bot na Discloud e painel no Render, ambos grátis), use o [modo ponte](#modo-ponte-bot-na-discloud--painel-no-render).

**Stack:** Node.js 20+, discord.js v14, Express, Socket.IO, SQLite (better-sqlite3), Chart.js, HTML/CSS/JS sem etapa de build, OAuth2 do Discord.

---

## Sumário

1. [Recursos](#recursos)
2. [Requisitos](#requisitos)
3. [Configuração no Discord Developer Portal](#configuração-no-discord-developer-portal)
4. [Instalação](#instalação)
5. [Variáveis de ambiente](#variáveis-de-ambiente)
6. [Executando](#executando)
7. [Primeiros passos no painel](#primeiros-passos-no-painel)
8. [Comandos](#comandos)
9. [Permissões e segurança](#permissões-e-segurança)
10. [Estrutura do projeto](#estrutura-do-projeto)
11. [Discloud (grátis, somente o bot)](#discloud-grátis-somente-o-bot)
12. [Modo ponte: bot na Discloud + painel no Render](#modo-ponte-bot-na-discloud--painel-no-render)
13. [Raspberry Pi (instalação automática)](#raspberry-pi-instalação-automática)
14. [Produção](#produção)
15. [Solução de problemas](#solução-de-problemas)

---

## Recursos

| Módulo | O que faz |
| --- | --- |
| **Site** | Página inicial com estatísticas reais (servidores, usuários, tickets, comandos), status online/offline e login. |
| **Painel** | Login com Discord, lista apenas dos servidores que você pode administrar, status do bot, cards de estatísticas, gráficos de atividade de 14 dias, atualização em tempo real, tema escuro e layout responsivo. |
| **Tickets** | Vários painéis (botões ou menu), várias categorias por painel com nome, emoji, cor, descrição, categoria de canal, cargos responsáveis, mensagem de abertura e até 5 perguntas iniciais. Reivindicar, adicionar/remover membros, fechar com motivo, transcript HTML, avaliação de 1 a 5, limite por usuário, cargos bloqueados e logs. **Central do atendimento** em cada ticket: assumir, transferir, saudar, finalizar, chamar membro (DM) e chamar equipe (com espera), adicionar/remover, mover de categoria, renomear e respostas prontas; o membro tem "Sair ou cancelar" e "Como libero minha DM?". |
| **Loja** | Vitrine com menu de produtos (preço, estoque, quantidade máxima, cargos e mensagem de entrega). O cliente escolhe e abre um canal de compra com a chave Pix e a Central do atendimento; envia o comprovante por botão; a equipe confirma o pagamento e o bot entrega os cargos, manda a entrega na DM e baixa o estoque. No painel: faturamento em R$, pedidos aguardando pagamento, gráficos, produtos, clientes, atendentes, pedidos com filtros e planilha. Separado das vendas da facção. |
| **Registro** | Painel com botão, até 10 perguntas (o formulário é dividido em etapas automaticamente), aprovação por um ou mais membros da equipe, cargos ao aprovar, cargos removidos, cargo de visitante, apelido automático, DM com o resultado, expulsão opcional ao reprovar, histórico e logs. |
| **Formulários** | Quantos formulários quiser, cada um com sua mensagem (editor visual), botão e até 5 perguntas. Dois tipos: **só avisar a equipe** (a resposta chega no canal da equipe, mencionando os cargos escolhidos) ou **com aprovação** (botões Aprovar/Reprovar no Discord e no painel, cargos dados ou removidos ao aprovar, DM com o resultado e motivo). Espera entre respostas, abrir/fechar o formulário, histórico com busca e logs. **Modelo de ausência:** o membro informa a data de início e a de retorno (DD/MM/AAAA ou "hoje"); no dia do início recebe o cargo de ausente e, no dia do retorno, o cargo é removido e ele recebe uma mensagem no privado. A aba **Ausências** mostra quem está ausente e as ausências agendadas, com opção de encerrar ou cancelar. |
| **Set** | Página própria no painel. O membro clica no botão e preenche nome, ID (opcional, pode exigir só números), escolhe o cargo numa lista e quem o recrutou numa lista de membros. A equipe aprova ou reprova no Discord ou no painel. Ao aprovar, o bot dá o cargo escolhido (e outros, se configurado), remove cargos como Visitante, troca de cargo quem já tinha outro do set e muda o apelido usando a tag do cargo, por exemplo `{tag} \| {nome}` → `PRO \| João`. Até 25 cargos por set, até 3 perguntas extras, ranking de recrutadores. Precisa da permissão **Gerenciar apelidos** e do cargo do bot acima dos membros e dos cargos do set; o dono do servidor nunca pode ser renomeado por bots. |
| **Moderação** | `/ban /unban /kick /timeout /untimeout /warn /warnings /unwarn /clear /lock /unlock /slowmode /nick /userinfo /serverinfo`, casos numerados, punições automáticas por quantidade de advertências, DM ao punido, motivo obrigatório opcional e ações também pelo painel. Banimentos feitos manualmente no Discord também são registrados. |
| **Logs** | Canal e ativação por tipo: entradas, saídas, mensagens apagadas/editadas, cargos, apelidos, canais criados/excluídos, banimentos, expulsões, advertências, outras punições, tickets, registros, formulários, sugestões e alterações administrativas. Visualizador com filtro e busca. |
| **Cargos** | Cargos automáticos (membros e bots), painéis de cargos por botão, menu ou reação (modos alternar/único/só adicionar/só remover) e cargos temporários com remoção automática. |
| **Sugestões** | Painel com formulário, sugestões anônimas opcionais, votos positivos/negativos, tópico de discussão, aprovar/recusar com justificativa, DM ao autor e histórico. |
| **Mensagens** | Editor visual de mensagens e embeds (título, descrição, cor, imagem, miniatura, autor, rodapé, campos, botões de link, emojis) com prévia ao estilo do Discord, modelos salvos, envio, agendamento com repetição, edição de mensagens já enviadas pelo bot e DMs (desativadas por padrão). |
| **Mensagens automáticas** | Mensagens que o bot envia sozinho em dias da semana e horários escolhidos (ex.: seg a sex às 08:00 e 20:00, no fuso do servidor) ou a cada intervalo (mínimo 5 minutos). Vários canais, menção opcional, editor visual, pausar/ativar, "Enviar agora", opção de apagar a mensagem anterior a cada envio e registro do último erro. Se o bot estiver desligado no horário, aquele envio é pulado (não manda atrasado). |
| **IA integrada (Claude)** | Responde dúvidas quando mencionam o bot ou em canais escolhidos, usando as instruções e a base de conhecimento do servidor. Analisa mensagens (ofensa, ameaça, golpe, spam, divulgação…) e avisa a equipe num canal, com opção de apagar as graves. `/ia perguntar`, e para a equipe `/ia resumir`, `/ia responder` e `/ia analisar`. Limite diário por servidor, intervalo por usuário e registro de tudo no painel. Precisa de `ANTHROPIC_API_KEY`. |
| **Bots conectados** | Só os donos: cole o token de outro bot e ele passa a rodar com todos os recursos, no mesmo processo e no mesmo painel, com nome e foto próprios. Token guardado criptografado. Ligar/desligar, reiniciar, trocar token e remover. |
| **Área do cliente** | Os donos criam login e senha para quem comprou o bot (página **Clientes**). O cliente entra em `/cliente`, vê plano, validade, avisos e suporte, e gerencia só os servidores do bot dele. Senha com hash, bloqueio após 5 erros, plano vencido bloqueia a gestão. |
| **Proteção** | **Automod** (convites, links, palavrões com detecção de disfarce, CAPS, menções, emojis, spam e mensagens repetidas; cada regra com sua punição), **anti-raid** (modo raid quando muita gente entra de uma vez, contas novas e sem foto), **anti-nuke** (pune quem apaga canais/cargos, bane ou expulsa em massa, cria webhooks ou adiciona bots; lista de confiança) e **verificação com captcha** em imagem. |
| **Níveis** | XP por mensagem (com intervalo) e por tempo em call, multiplicadores por cargo, cargos de recompensa por nível, aviso ao subir de nível, ranking no painel e página pública opcional. `/rank`, `/top` e `/xp` (equipe). |
| **Sorteios** | Botão de participar, vários ganhadores, requisitos (cargo, nível, dias no servidor), sorteio automático no fim, sortear de novo e cancelar. `/sorteio` e pelo painel. |
| **Voz e contadores** | **Calls temporárias** (entra em "Criar sala" e ganha uma call própria, apagada quando esvazia; o dono usa `/call` para nome, limite, trancar, expulsar e transferir), **logs de voz** (entrou, saiu, trocou de call) e **canais contadores** (membros, pessoas, bots, em call, boosts…) atualizados a cada 10 minutos. |
| **Bot na call** | Na página **Voz e contadores**, aba *Bot na call*: o bot fica parado na call escolhida com microfone e áudio desligados (não fala nem escuta, não precisa de biblioteca de voz). Volta sozinho se alguém o tirar ou mover. Precisa da permissão **Conectar** na call. |
| **Whitelist** | O membro clica no botão e responde as perguntas passo a passo numa mensagem que só ele vê (ID na cidade, perguntas escritas e de escolha). Três modos: a equipe aprova tudo, o bot corrige sozinho pela nota, ou o bot reprova sozinho quem tira nota baixa e a equipe aprova o resto. Ao aprovar, dá e tira cargos e avisa no privado. Espera para tentar de novo, limite de tentativas, tempo para responder, ID repetido bloqueado, pedidos com busca no painel. |
| **FiveM (cidade)** | Script para a cidade (`drn_bridge`, baixado já configurado pelo painel; vRP Creative, vRPex, QBCore, ESX ou sem framework). Quando a pessoa entra na cidade, o bot liga o Discord dela ao ID e ao nome do personagem e **muda o apelido** (ex.: `1532 \| João Silva`), sempre ou só na primeira vez, e pode dar um cargo. **Painel de status** no Discord atualizado a cada minuto: online/offline, jogadores, **próximo RR** e **connect** (com botão para cfx.re). Libera a whitelist no banco da cidade quando a equipe aprova no Discord e pode barrar na conexão quem não tem o cargo de aprovado. Chave secreta por servidor. |
| **Farm** | Cada membro clica em **Abrir meu farm** e ganha um canal privado (ele e a equipe). No canal, **Registrar farm** abre uma janela com o item, a quantidade e a **print**. A equipe aprova ou recusa pelo Discord ou pelo painel (ou soma na hora, se a aprovação estiver desligada). Metas por item e período (dia, semana ou mês), barra de progresso fixada no canal, aviso quando bate a meta, ranking no painel e resumo automático na virada do período. |
| **Ações** | **Registrar ação** pergunta o tamanho (pequena, média ou grande, com limite de pessoas e lista de ações) e cria o painel da ação com os botões **Vitória**, **Derrota**, **Entrar / Sair da ação** e Cancelar. O resultado conta para todos que estavam na ação: placar, aproveitamento por tamanho, ranking da equipe e histórico no painel. |
| **Baú** | Botões **Colocar no baú** (nome do produto livre + quantidade), **Retirar do baú** (lista com o estoque) e **Últimas movimentações**. Estoque atualizado na mensagem, canal de registros, quem pode colocar e retirar, motivo obrigatório opcional e, no painel, estoque, histórico com filtros, correção de estoque e ranking de quem mexeu. |
| **Vendas da facção** | **Registrar venda** com tabela de produtos e preços (ou produto livre), quantidade, valor e comprador. Comissão automática, baixa no baú e devolução ao cancelar. No painel: faturamento de hoje, da semana e do mês, gráficos por dia, ranking de vendedores, produtos e compradores, histórico com filtros e planilha (CSV). |
| **Página de vendas** | Página pública `/vendas` para vender o bot: título, destaques, recursos, planos e preços, passos, perguntas frequentes e contatos (Discord, WhatsApp, Instagram, e-mail). Editada pelo dono em **Página de vendas** no painel. |
| **Atividade e convites** | Resumo de mensagens, entradas/saídas e tempo em call por dia; **tempo em call por cargo** (relatório da equipe, mostrando quem ficou sem call); **rastreio de convites** (quem convidou quem, ranking, quem saiu, contas novas) com `/convites` e as variáveis `{inviter}` e `{invites}` nas boas-vindas. |
| **Comandos personalizados** | Comandos próprios (`!regras`, `/cmd regras`) e respostas automáticas quando a mensagem é igual a uma palavra ou contém uma frase. Editor visual, variáveis (`{user}`, `{args}`…), limite por cargo/canal e contador de usos. |
| **Notificações** | Avisa quando sai vídeo novo num canal do **YouTube** (sem chave) ou quando alguém entra ao vivo na **Twitch** (precisa de `TWITCH_CLIENT_ID` e `TWITCH_CLIENT_SECRET`). Mensagem e cargo marcados à escolha, botão de teste. |
| **Comunidade** | **Destaques** (mensagens com ⭐ suficientes vão para um canal), **aniversários** (`/aniversario`, aviso no dia e cargo por 24 h) e **economia** (`/saldo /daily /trabalhar /pagar /loja /ricos`, loja de cargos, ajuste de saldo no painel). Também **lembretes** com `/lembrete`. |
| **Backup do servidor** | Guarda cargos, categorias, canais e permissões (até 10 backups). Compara com o servidor atual e **recria só o que está faltando**, sem apagar nada — ideal depois de um ataque. Download em JSON. |
| **Anúncios** | Envio para vários canais, menção (@everyone/@here só para administradores, ou um cargo), agendamento e repetição, histórico com resultado por canal e reutilização. |
| **Configurações** | Prefixo, idioma (pt-BR/en-US), fuso horário, cor padrão, canais principais, cargos de administração e moderação, ativação de cada módulo e mensagens de boas-vindas/saída/DM. |
| **Permissões do painel** | Acesso parcial por cargo, módulo a módulo. |
| **Auditoria** | Quem alterou o quê no painel, com valor anterior e novo, data e hora. |

Nada no painel é demonstrativo: todos os números vêm do banco de dados ou do Discord, e todos os botões chamam a API real.

---

## Requisitos

- **Node.js 20.11 ou superior** (testado no Node 22).
- Ferramentas de compilação só se não houver binário pré-compilado do `better-sqlite3` para a sua plataforma (Windows: "Desktop development with C++" do Visual Studio Build Tools; Linux: `build-essential` e `python3`).
- Uma aplicação no [Discord Developer Portal](https://discord.com/developers/applications).

---

## Configuração no Discord Developer Portal

1. **Crie a aplicação**
   Acesse <https://discord.com/developers/applications> → **New Application** → dê um nome → **Create**.
   Em **General Information**, copie o **Application ID** → `DISCORD_CLIENT_ID`.

2. **Crie o bot e pegue o token**
   Aba **Bot** → **Reset Token** → copie → `DISCORD_TOKEN`. Esse token dá controle total do bot: nunca o publique nem o envie ao navegador (o projeto nunca faz isso).

3. **Ative as intents privilegiadas** (aba **Bot** → *Privileged Gateway Intents*):
   - ✅ **Server Members Intent**: entradas e saídas, cargos automáticos, logs de membros, registro.
   - ✅ **Message Content Intent**: logs de mensagens apagadas/editadas, transcripts e comandos por prefixo.
   - *Presence Intent* não é necessária.

   Sem essas duas intents o bot não conecta (erro "Used disallowed intents").

4. **Configure o OAuth2 do painel** (aba **OAuth2**)
   - Copie o **Client Secret** (*Reset Secret*) → `DISCORD_CLIENT_SECRET`.
   - Em **Redirects**, adicione exatamente `{BASE_URL}/auth/callback`, por exemplo `http://localhost:3000/auth/callback` (desenvolvimento) e `https://painel.seudominio.com/auth/callback` (produção). Precisa ser idêntico ao `BASE_URL` do `.env`.

5. **Convide o bot para o servidor**
   Com o projeto rodando, use **Adicionar ao servidor** no site (rota `/auth/invite`), ou monte o link no **OAuth2 → URL Generator** com:
   - Scopes: `bot` e `applications.commands`
   - Permissões: **Administrator** (mais simples), ou no mínimo: Gerenciar cargos, Gerenciar canais, Expulsar membros, Banir membros, Moderar membros, Gerenciar apelidos, Gerenciar mensagens, Gerenciar tópicos, Ver registro de auditoria, Ver canais, Enviar mensagens, Enviar mensagens em tópicos, Criar tópicos públicos, Inserir links, Anexar arquivos, Ler histórico, Adicionar reações e Usar emojis externos.

6. **Posição do cargo do bot**
   Em *Configurações do servidor → Cargos*, arraste o cargo do bot **acima** de todos os cargos que ele vai dar, remover ou moderar. O Discord não deixa o bot mexer em cargos ou membros acima dele; o painel mostra esses cargos desabilitados.

---

## Instalação

```bash
cd discord-bot
```

```bash
npm install
```

```bash
cp .env.example .env
```

Edite o `.env` (veja a próxima seção). Para gerar o `SESSION_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Para conferir a instalação sem conectar ao Discord (sintaxe, comandos, configurações padrão, traduções e servidor web):

```bash
npm run check
```

---

## Variáveis de ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `DISCORD_TOKEN` | sim | Token do bot. |
| `DISCORD_CLIENT_ID` | sim | Application ID. |
| `DISCORD_CLIENT_SECRET` | sim | Client Secret do OAuth2. |
| `SESSION_SECRET` | sim | String aleatória com 32+ caracteres. Também deriva a chave que criptografa os tokens OAuth guardados na sessão. |
| `BASE_URL` | sim | URL pública do painel, sem barra final. |
| `MODE` | não | `all` (padrão): bot + painel. `bot`: só o bot. `panel`: só o painel, ligado a um bot remoto pelo modo ponte. |
| `PANEL_URL` | não | Só no bot (`MODE=bot`): endereço https do painel no modo ponte. |
| `BRIDGE_SECRET` | no modo ponte | Mesmo valor no bot e no painel, 32+ caracteres. Autentica a conexão entre os dois. |
| `DASHBOARD_ENABLED` | não | `false` é o mesmo que `MODE=bot`: roda só o bot, sem o painel (padrão `true`). Sem o painel, `DISCORD_CLIENT_SECRET`, `SESSION_SECRET` e `BASE_URL` não são exigidos. |
| `PORT` | não | Porta HTTP (padrão `3000`). |
| `HOST` | não | Interface do painel. Use `127.0.0.1` quando o acesso externo for por túnel (o script do Raspberry Pi já faz isso). |
| `DEV_GUILD_ID` | não | Se definido, os comandos slash são registrados só nesse servidor (aparecem na hora). Vazio = registro global (pode levar alguns minutos). |
| `AUTO_DEPLOY_COMMANDS` | não | Registrar os comandos ao iniciar (padrão `true`). |
| `OWNER_IDS` | recomendado | IDs de usuário (separados por vírgula) dos donos do bot. **Só os donos conseguem entrar no painel com o Discord**; clientes entram com usuário e senha. O dono da aplicação no Developer Portal também é reconhecido, mas no Render isso só funciona com o bot ligado, por isso coloque o seu ID aqui também. |
| `SESSION_TTL_HOURS` | não | Duração da sessão (padrão 168 h). |
| `TRUST_PROXY` | não | `true` atrás de Nginx/Cloudflare/etc., para IP real e cookies seguros. |
| `DATABASE_PATH` | não | Arquivo SQLite (padrão `./data/bot.sqlite`). |
| `TRANSCRIPTS_DIR` | não | Pasta dos transcripts HTML. |
| `LOG_RETENTION_DAYS` | não | Dias para manter os logs de eventos (0 = sempre). |
| `LOG_LEVEL` | não | `error`, `warn`, `info` ou `debug`. |
| `BRAND_NAME` | não | Nome exibido no site e no painel. |
| `ANTHROPIC_API_KEY` | para a IA | Chave da API da Anthropic (console.anthropic.com). Vai no `.env` do bot. |
| `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET` | para avisos da Twitch | Crie um app em dev.twitch.tv/console. Vai no `.env` do bot. O YouTube não precisa de chave. |
| `AI_MODEL` | não | Modelo da IA (padrão `claude-opus-5-5`; mais baratos: `claude-sonnet-5-5`, `claude-haiku-5-5`). |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | não | Login do dono com usuário e senha em `/dono` (no `.env` do painel). Quem entra assim é dono do bot e gerencia todos os servidores. Senha de 6+ caracteres; bloqueio de 15 min após 5 erros. Deixe vazio para desligar. |
| `MAX_EXTRA_BOTS` | não | Quantos bots extras podem ser conectados (padrão 10). |
| `PRIVACY_CONTACT` | recomendado | Contato para pedidos de privacidade (LGPD), mostrado em `/privacidade`: e-mail, link `https://` ou texto. |
| `PRIVACY_UPDATED` | não | Data da última atualização da política de privacidade (texto livre). |

---

## Executando

```bash
npm start
```

Desenvolvimento, reiniciando ao salvar arquivos:

```bash
npm run dev
```

Registrar os comandos slash manualmente (só necessário com `AUTO_DEPLOY_COMMANDS=false`):

```bash
npm run deploy
```

Depois abra `BASE_URL` (por exemplo <http://localhost:3000>) e clique em **Entrar com Discord**.

O banco SQLite e as migrações são criados automaticamente na primeira execução.

---

## Primeiros passos no painel

1. **Configurações → Geral**: idioma, fuso horário, cargos de administração e de moderação.
2. **Configurações → Módulos**: ative os módulos que vai usar (tickets, registro, sugestões, boas-vindas etc.).
3. **Logs → Configuração**: escolha um canal por tipo de evento (ou use "Aplicar a todos").
4. **Tickets → Painéis**: crie um painel, adicione categorias e clique em **Publicar**.
5. **Registro**: cadastre as perguntas, defina canal de análise e cargos, e publique o painel.
6. **Formulários → Formulários**: clique em **Novo formulário**, escolha o tipo (só avisar ou com aprovação), o canal da mensagem, o canal da equipe e as perguntas, salve e clique em **Publicar**. As respostas aparecem na aba **Respostas** e no canal da equipe.
7. **Cargos**: cargos automáticos, painéis de cargos e cargos temporários.
8. **Permissões do painel**: libere módulos específicos para cargos da equipe.

Placeholders aceitos nas mensagens: `{user}`, `{user.name}`, `{user.tag}`, `{user.id}`, `{user.avatar}`, `{server}`, `{server.icon}`, `{memberCount}`. No apelido do registro: `{q1}` a `{q10}` e `{user.name}`.

---

## Comandos

Todos os comandos são slash (`/`). Com o módulo **Comandos por prefixo** ativo, também funcionam com o prefixo configurado (padrão `!`), por exemplo `!ban @usuário motivo`.

| Comando | Descrição | Permissão |
| --- | --- | --- |
| `/ban` `/unban` | Banir/desbanir (com apagar mensagens de até 7 dias) | Banir membros |
| `/kick` | Expulsar | Expulsar membros |
| `/timeout` `/untimeout` | Castigo temporário (`10m`, `2h`, `1d`…) | Moderar membros |
| `/warn` `/warnings` `/unwarn` | Advertências e histórico | Moderar membros |
| `/clear` | Apagar até 100 mensagens (filtro por usuário) | Gerenciar mensagens |
| `/lock` `/unlock` | Trancar/destrancar canal | Gerenciar canais |
| `/slowmode` | Modo lento | Gerenciar canais |
| `/nick` | Alterar apelido | Gerenciar apelidos |
| `/userinfo` `/serverinfo` | Informações | todos |
| `/ticket fechar/reivindicar/adicionar/remover/renomear` | Gerenciar o ticket atual | equipe do ticket |
| `/sugerir` | Enviar sugestão | todos |
| `/cargotemp adicionar/remover/listar` | Cargos temporários | Gerenciar cargos |
| `/ping` `/ajuda` | Latência e ajuda | todos |

Os cargos definidos como **moderação** ou **administração** nas configurações também podem usar os comandos de moderação. As permissões são verificadas no momento da execução, e a hierarquia de cargos sempre é respeitada.

---

## Permissões e segurança

**Quem acessa o painel de um servidor**
- **Acesso total:** dono do servidor, membros com *Administrador* ou *Gerenciar servidor* e membros com um dos *cargos de administração* configurados.
- **Acesso parcial:** membros com um cargo liberado em *Permissões do painel*, apenas nos módulos marcados. Quem tem acesso parcial não pode alterar cargos de administração/moderação nem as permissões do painel.
- O acesso é conferido **no servidor, a cada requisição e a cada conexão em tempo real**, com os cargos atuais do membro no Discord. Tirar o cargo de alguém tira o acesso na hora.

**Proteções implementadas**
- Login OAuth2 com parâmetro `state`, regeneração da sessão no login e escopos mínimos (`identify guilds`).
- Tokens OAuth guardados na sessão criptografados com AES-256-GCM; o token do bot nunca sai do servidor.
- Sessões em SQLite com cookie `httpOnly`, `SameSite=Lax` e `Secure` quando o `BASE_URL` é https.
- Proteção CSRF (token sincronizado no cabeçalho `X-CSRF-Token` + verificação de `Origin`).
- Validação de toda entrada com zod; limites do Discord (tamanho de embeds, campos, botões) checados antes do envio.
- Limite de requisições: API geral, login e ações sensíveis (envios, punições).
- Helmet com Content Security Policy sem scripts inline; transcripts servidos em sandbox com CSP própria.
- Registro de segurança (logins, falhas, acessos negados, CSRF inválido), visível aos donos em *Segurança*.
- Auditoria de todas as alterações feitas pelo painel.
- @everyone/@here em anúncios apenas para administradores; mensagens privadas desativadas por padrão e sempre identificadas com o nome do servidor.

---

### Privacidade (LGPD)

- O site tem uma política de privacidade em `/privacidade`, com link no rodapé, na página inicial e no menu do painel. Ela é preenchida com o nome do bot, o tempo de sessão e a retenção de logs desta instalação. Configure `PRIVACY_CONTACT` para que ela mostre um contato real.
- O único cookie é o `sid`, de sessão, que é essencial para o login. Não há cookies de análise nem de anúncios, então não é preciso banner de consentimento.
- As fontes (Inter e JetBrains Mono, licença OFL) são servidas pelo próprio painel. O site não chama Google Fonts nem outro serviço de terceiros, além das imagens do próprio Discord.
- Este texto é um ponto de partida. Revise-o com um profissional se o bot for usado comercialmente.

## Estrutura do projeto

```
discord-bot/
├── scripts/
│   ├── check.js              # verificação offline (npm run check)
│   ├── deploy-commands.js    # registro manual dos comandos slash
│   ├── discloud-zip.js       # gera o pacote da Discloud (npm run discloud)
│   └── install-raspberry.sh  # instalação automática no Raspberry Pi
└── src/
    ├── index.js              # inicialização: banco → bot → painel
    ├── config/               # variáveis de ambiente e constantes (módulos, tipos de log, padrões)
    ├── database/             # conexão SQLite, migrações e repositórios por entidade
    ├── bot/client.js         # cliente discord.js (intents, partials)
    ├── commands/             # comandos (moderation/, info/, utility/)
    ├── events/               # eventos do Discord
    ├── handlers/             # carregamento e execução de comandos, interações e eventos
    ├── systems/              # regras de negócio: tickets, registro, moderação, logs, cargos, sugestões, mensagens, agendador
    ├── services/             # configurações, auditoria, estatísticas, OAuth2, acesso, criptografia, barramento de eventos
    ├── validators/           # schemas zod
    ├── locales/              # pt-BR e en-US
    ├── utils/                # logger, tempo, placeholders, construtor de mensagens, transcript, permissões
    ├── routes/               # rotas HTTP (/auth, /api, /api/guilds/:id/…)
    ├── controllers/          # controladores da API
    ├── bridge/               # modo ponte: bot e painel em hospedagens diferentes
    ├── resources/fivem/      # script da cidade (drn_bridge), baixado já configurado pela página FiveM
    └── dashboard/
        ├── server.js         # Express + segurança + arquivos estáticos
        ├── socket.js         # Socket.IO com sessão e salas por servidor/módulo
        ├── sessionStore.js   # sessões em SQLite
        ├── middleware/       # autenticação, CSRF, acesso ao servidor, rate limit, erros
        └── public/           # site e SPA do painel (HTML, CSS, JS em módulos)
```

**Como as partes conversam:** o painel chama a API REST (`/api/guilds/:id/...`), que valida a entrada, confere a permissão e chama os mesmos `systems/` usados pelos comandos. Os sistemas gravam no banco e publicam eventos no barramento interno (`services/eventBus.js`); o Socket.IO repassa esses eventos só para quem tem acesso ao módulo daquele servidor. As configurações ficam em cache e são invalidadas a cada alteração, então o bot usa os valores novos imediatamente.

No **modo ponte**, o painel (`MODE=panel`) cuida só do login, das sessões e do CSRF; as demais chamadas da API seguem pelo WebSocket autenticado que o bot abre até o painel e são executadas pelo bot com as mesmas rotas, validações e permissões. Os eventos em tempo real voltam pelo mesmo caminho.

---

## Discloud (grátis, somente o bot)

No plano grátis, a Discloud hospeda apenas **bots**: sites, como o painel, exigem um plano pago. Para ter o painel sempre online, veja o [modo ponte](#modo-ponte-bot-na-discloud--painel-no-render). Sem ele, o fluxo é este: o **bot fica online na Discloud** e o **painel roda no seu PC** quando você quiser configurar.

1. No seu PC: `npm install`, preencha o `.env` com `BASE_URL=http://localhost:3000` e cadastre `http://localhost:3000/auth/callback` em OAuth2 → Redirects.
2. Rode `npm start`, abra <http://localhost:3000> e configure tudo pelo painel.
3. Pare com **Ctrl+C**. Nunca deixe o bot rodando no PC e na Discloud ao mesmo tempo, senão ele responde em dobro.
4. Gere o pacote de envio:

```bash
npm run discloud
```

5. Envie o `discloud-upload.zip` pelo site ou pelo bot da Discloud.

O ZIP leva o `discloud.config`, o código, o banco de dados com as suas configurações e um `.env` com `MODE=bot` (só o bot). Ele contém o token: não compartilhe.

**Para mudar configurações depois:** pare o bot na Discloud, baixe um backup dos arquivos da aplicação e coloque a pasta `data/` dele no projeto do seu PC, para não perder tickets, advertências e outros dados registrados enquanto o bot estava online. Depois repita os passos 2 a 5.

O plano grátis tem cerca de 100 MB de RAM e o bot já foi ajustado para gastar pouco. Se ele reiniciar por falta de memória em servidores grandes, aumente o `RAM` no `discloud.config`, se o seu plano permitir.

## Modo ponte: bot na Discloud + painel no Render

Assim o painel fica online o tempo todo, sem PC ligado, e tudo continua grátis (sem cartão). O **bot** roda na Discloud com o banco de dados; o **painel** roda no plano grátis do Render e conversa com o bot por uma conexão segura (WebSocket) que o próprio bot abre até o painel. Todas as ações do painel são executadas pelo bot, então os dados ficam num lugar só.

### 1. Gere os segredos

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Rode duas vezes: um resultado é o `BRIDGE_SECRET` (vai no bot e no painel), o outro é o `SESSION_SECRET` do painel.

### 2. Painel no Render

1. Crie uma conta em <https://render.com> (dá para entrar com o GitHub) e envie este projeto para um repositório seu no GitHub. **Não envie o `.env`** (ele já está no `.gitignore`).
2. **New → Web Service**, escolha o repositório e preencha:
   - **Root Directory:** `discord-bot` (a pasta onde está o `package.json`)
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
3. Em **Environment**, adicione:

| Variável | Valor |
| --- | --- |
| `MODE` | `panel` |
| `BASE_URL` | `https://SEU-APP.onrender.com` (o endereço que o Render mostrar, sem barra final) |
| `TRUST_PROXY` | `true` |
| `DISCORD_CLIENT_ID` | Application ID |
| `DISCORD_CLIENT_SECRET` | Client Secret |
| `SESSION_SECRET` | um dos segredos do passo 1 |
| `BRIDGE_SECRET` | o outro segredo do passo 1 |
| `OWNER_IDS` | seu ID de usuário (opcional) |

O painel **não** precisa do `DISCORD_TOKEN`.

4. No Developer Portal, em **OAuth2 → Redirects**, adicione `https://SEU-APP.onrender.com/auth/callback`.
5. Abra o endereço do painel. Enquanto o bot não se conectar, ele aparece como offline.

### 3. Bot na Discloud

1. No `.env` do seu PC, preencha:

```env
PANEL_URL=https://SEU-APP.onrender.com
BRIDGE_SECRET=o-mesmo-segredo-da-ponte
```

2. Gere o pacote. **No primeiro envio**, se você já configurou o bot pelo painel do PC, leve o banco junto:

```bash
npm run discloud -- --with-data
```

Nos envios seguintes (atualização de código), use só `npm run discloud`: no modo ponte o ZIP **não** leva a pasta `data/`, para não apagar os tickets e as configurações que o bot já tem online.

3. Envie o `discloud-upload.zip` na Discloud. O log do bot deve mostrar `Conectado ao painel remoto`, e o painel passa a mostrar o bot online.

### Bom saber

- O plano grátis do Render "dorme" após uns 15 minutos sem tráfego e acorda no próximo acesso (a primeira abertura pode levar perto de um minuto). As tentativas de reconexão do bot também acordam o painel.
- O disco do Render grátis é apagado a cada reinício: você precisa entrar de novo no painel, e o log de segurança da página **Sistema** recomeça. Os dados do bot (tickets, configurações, logs) não são afetados, porque ficam na Discloud.
- O painel só aceita o bot que apresentar o `BRIDGE_SECRET` certo. Se o segredo vazar, troque-o nos dois lados.
- Nunca rode o bot no PC enquanto ele estiver online na Discloud.

---

## Raspberry Pi (instalação automática)

Com o Raspberry Pi OS **64-bit**, copie o projeto para o Pi, entre na pasta e rode:

```bash
bash scripts/install-raspberry.sh
```

O script instala o Node.js e as dependências, pede os dados do Discord e cria o `.env`. Se você quiser, ele também configura o **Tailscale Funnel**, que dá um endereço HTTPS fixo e grátis para o painel, sem domínio e sem abrir portas. Depois ele cria um serviço que inicia o bot junto com o Pi e o reinicia se cair, e agenda um backup diário do banco em `~/backups`. No final, mostra o endereço que você deve cadastrar em OAuth2 → Redirects. Pode rodar o script de novo depois de atualizar os arquivos.

## Produção

- Use HTTPS com um proxy reverso (Nginx, Caddy, Cloudflare Tunnel) apontando para a `PORT`. Defina `BASE_URL=https://...` e `TRUST_PROXY=true`; o proxy precisa repassar WebSockets (cabeçalhos `Upgrade`/`Connection`) para o tempo real funcionar.
- Cadastre o redirect `https://seu-dominio/auth/callback` no Developer Portal.
- Mantenha o processo ativo com pm2, systemd ou Docker. Exemplo com pm2:

```bash
pm2 start src/index.js --name discord-bot
```

- Faça backup da pasta `data/` (banco e transcripts).
- O projeto roda em **um único processo**. Para muitos servidores (2.500+), o Discord exige *sharding*; nesse caso será preciso separar bot e painel e trocar o barramento interno por Redis.

---

## Solução de problemas

| Problema | Solução |
| --- | --- |
| `Used disallowed intents` | Ative *Server Members* e *Message Content* no Developer Portal (aba Bot). |
| `invalid redirect_uri` no login | O redirect cadastrado precisa ser idêntico a `{BASE_URL}/auth/callback`. |
| Comandos slash não aparecem | Registro global pode levar alguns minutos. Use `DEV_GUILD_ID` para testes ou rode `npm run deploy`. |
| "Missing Permissions" ao dar cargos | Suba o cargo do bot acima dos cargos que ele gerencia. |
| Servidor não aparece no painel | É preciso ter *Gerenciar servidor*, ser administrador ou ter um cargo liberado. Use **Atualizar lista**. |
| Tempo real não conecta em produção | Confira se o proxy repassa WebSockets e se o `BASE_URL` corresponde ao domínio acessado. |
| Erro ao instalar `better-sqlite3` | Instale as ferramentas de compilação (veja Requisitos) ou use uma versão LTS do Node. |
