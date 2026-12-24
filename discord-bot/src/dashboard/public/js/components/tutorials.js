/**
 * Tutoriais "Como usar" de cada página do painel: o que a página faz, o passo a passo para
 * configurar e dicas. Abertos pelo botão de ajuda no topo da página.
 */
import { html, ic, modal } from '../ui.js';

const T = {
  servers: {
    what: 'Lista os servidores em que você pode mexer no painel.',
    steps: ['Clique no servidor que quer configurar.', 'Se o servidor não aparece, confira se o bot está nele e se você tem permissão de administrador lá.'],
  },
  overview: {
    what: 'Resumo do servidor: membros, atividade, módulos ligados e avisos do que falta configurar.',
    steps: ['Leia os avisos em amarelo: eles dizem o que ainda falta configurar.', 'Use os atalhos para ir direto aos módulos mais usados.', 'Os números se atualizam sozinhos enquanto a página está aberta.'],
  },
  settings: {
    what: 'Configurações gerais do servidor e a lista de módulos (liga e desliga cada recurso).',
    steps: ['Em Módulos, ligue só o que vai usar.', 'Em Geral, escolha os cargos de administrador e de moderador (a equipe).', 'Em Aparência das mensagens, escolha a cor e o estilo das caixas do bot.', 'Clique em Salvar. Vale na hora no Discord.'],
    tips: ['Os cargos da equipe são usados em vários lugares: tickets, automod, aprovações.'],
  },
  tickets: {
    what: 'Atendimento em canais privados: o membro clica num botão, abre um canal só dele com a equipe.',
    steps: ['Crie uma categoria de ticket (ex.: Suporte, Denúncia) e escolha a categoria do Discord e os cargos da equipe.', 'Edite a mensagem do painel e escolha o canal.', 'Clique em Publicar. O painel aparece no Discord com o botão.', 'Quando o atendimento acabar, feche o ticket: o histórico (transcript) fica salvo no canal de logs.'],
    tips: ['Dentro do ticket, os botões da central deixam chamar o membro, adicionar pessoas, assumir o atendimento e mais.'],
  },
  store: {
    what: 'Loja no Discord: o cliente escolhe o produto, abre um canal de compra, paga por Pix e recebe o produto sozinho.',
    steps: ['Em Configurar e publicar, crie os produtos (nome, preço, estoque, cargos entregues).', 'Escolha como receber: Pix manual (chave Pix) ou Pix automático (Mercado Pago).', 'Escolha o canal da vitrine e clique em Publicar vitrine.', 'Os pedidos aparecem na aba Pedidos.'],
    tips: ['Produto com Basic, Pro, Premium ou Exclusive no nome entrega um bot DRN sozinho depois do pagamento (só no seu servidor).', 'Com Pix automático, ninguém precisa conferir comprovante.'],
  },
  reviews: {
    what: 'Avaliações de 1 a 5 estrelas com comentário, mostradas num canal público.',
    steps: ['Escolha o canal onde as avaliações aparecem.', 'Publique o painel com o botão Avaliar ou use o comando /avaliar.', 'Acompanhe a média e os comentários aqui.'],
  },
  suggestions: {
    what: 'Os membros mandam ideias, a comunidade vota e a equipe aprova ou recusa.',
    steps: ['Escolha o canal onde as sugestões aparecem.', 'Escolha os cargos que podem aprovar.', 'Publique o painel com o botão de sugerir.'],
  },
  registration: {
    what: 'Formulário de entrada: o membro responde perguntas e a equipe aprova.',
    steps: ['Escreva as perguntas do registro.', 'Escolha o canal onde os pedidos chegam para a equipe e os cargos dados ao aprovar.', 'Publique o painel de registro.'],
  },
  set: {
    what: 'O membro informa nome, ID, cargo e quem recrutou. Ao aprovar, o bot dá o cargo e muda o apelido (ex.: PRO | Nome).',
    steps: ['Cadastre os cargos que podem ser pedidos e a sigla de cada um (ex.: PRO).', 'Escolha o canal onde os pedidos chegam.', 'Publique o painel no Discord.'],
    tips: ['O cargo do bot precisa estar acima dos cargos que ele vai dar.'],
  },
  forms: {
    what: 'Botões que abrem formulários (candidatura, denúncia, pedido). As respostas chegam para a equipe.',
    steps: ['Crie um formulário e escreva as perguntas.', 'Escolha o canal das respostas e se precisa de aprovação.', 'Publique o painel com o botão.'],
  },
  roles: {
    what: 'Cargos automáticos ao entrar, painéis de cargos por botão e cargos temporários.',
    steps: ['Em Automáticos, escolha os cargos que todo mundo ganha ao entrar.', 'Em Painéis, crie botões para o membro pegar cargos sozinho.', 'Publique o painel no canal escolhido.'],
    tips: ['O cargo do bot precisa estar acima dos cargos dos painéis.'],
  },
  teams: {
    what: 'Times da equipe e bate-ponto: quem está em serviço e por quanto tempo.',
    steps: ['Crie as equipes e escolha o cargo de cada uma.', 'Publique o painel de bate-ponto.', 'Os membros clicam em Entrar e Sair de serviço (ou usam /ponto).', 'Veja as horas de cada um aqui.'],
  },
  moderation: {
    what: 'Punições (advertir, castigar, expulsar, banir), histórico de casos e punições automáticas.',
    steps: ['Em Configurar, escolha o canal de logs de moderação.', 'Defina punições automáticas por número de advertências (ex.: 3 advertências = castigo de 1 hora).', 'Puna pelo painel ou pelos comandos /advertir, /castigar, /banir.'],
  },
  protection: {
    what: 'Protege o servidor sozinho: automod, anti-raid, anti-nuke e verificação.',
    steps: ['Na Visão geral, clique em Proteção forte para ligar tudo de uma vez.', 'Escolha um canal de alertas só da equipe (abas Anti-raid e Anti-nuke).', 'Coloque o cargo do bot no topo da lista de cargos do servidor.', 'Na aba Anti-nuke, coloque na lista de confiança os admins que podem fazer tudo.'],
    tips: ['Durante um ataque, use Trancar servidor: só a equipe consegue mandar mensagem até destrancar.', 'A nota de segurança mostra o que falta para proteger melhor.'],
  },
  backups: {
    what: 'Guarda cargos, canais e permissões. Se alguém apagar tudo, o bot recria o que falta.',
    steps: ['Clique em Fazer backup agora.', 'Ligue o backup automático para ter sempre uma cópia recente.', 'Para recuperar, escolha o backup e clique em Restaurar.'],
  },
  levels: {
    what: 'XP por mensagem e por tempo em call, ranking e cargos de recompensa.',
    steps: ['Ajuste quanto XP cada mensagem vale.', 'Adicione cargos de recompensa por nível.', 'Escolha o canal de aviso de subida de nível.', 'Os membros usam /rank e /top.'],
  },
  giveaways: {
    what: 'Sorteios com botão de participar e sorteio automático no fim.',
    steps: ['Clique em Novo sorteio.', 'Escolha o prêmio, o canal, a duração e quantos ganham.', 'Opcional: exija um cargo para participar.', 'O bot sorteia sozinho no fim e avisa os ganhadores.'],
  },
  polls: {
    what: 'Enquetes com botões de voto e resultado em tempo real.',
    steps: ['Clique em Nova enquete e escreva a pergunta e as opções.', 'Escolha o canal e a duração.', 'Publique. O resultado aparece aqui e no Discord.'],
  },
  events: {
    what: 'Eventos com inscrição: Participar, Talvez, Sair, vagas e lembrete.',
    steps: ['Clique em Novo evento e preencha nome, data e vagas.', 'Escolha o canal e, se quiser, um cargo para os inscritos.', 'Publique. O bot lembra os inscritos antes de começar.'],
  },
  community: {
    what: 'Destaques com estrelas, aniversários e economia com loja de cargos.',
    steps: ['Ligue o que quiser usar em cada aba.', 'Destaques: escolha o canal e quantas ⭐ uma mensagem precisa.', 'Aniversários: escolha o canal do parabéns.', 'Economia: crie itens da loja (cargos) e o preço.'],
  },
  voice: {
    what: 'Calls temporárias, canais contadores e o bot parado numa call.',
    steps: ['Calls temporárias: escolha a call "Criar sala". Quem entrar ganha uma call própria.', 'Contadores: escolha o que mostrar (membros, online) e o bot cria o canal.', 'Bot na call: escolha a call e o bot fica lá mutado.'],
  },
  activity: {
    what: 'Movimento do servidor: mensagens, entradas, tempo em call e quem mais convida.',
    steps: ['Escolha o período no topo.', 'Veja quem mais fala, quem mais fica em call e quem mais trouxe gente.'],
  },
  reports: {
    what: 'Resumo de tudo o que aconteceu no servidor, e envio automático num canal.',
    steps: ['Escolha o período para ver o relatório aqui.', 'Para receber sozinho, escolha o canal e a frequência (diário, semanal, mensal) e salve.'],
  },
  whitelist: {
    what: 'Perguntas de whitelist respondidas no Discord, com aprovação ou correção automática.',
    steps: ['Escreva as perguntas (e as respostas certas, se quiser correção automática).', 'Escolha o cargo de liberado e o canal onde chegam as respostas.', 'Publique o painel com o botão de fazer whitelist.'],
  },
  fivem: {
    what: 'Liga a cidade ao Discord: apelido com o ID do jogo e painel com status, jogadores e connect.',
    steps: ['Coloque o IP e a porta da cidade.', 'Escolha o formato do apelido (ex.: {id} | {nome}).', 'Escolha o canal do painel de status e publique.', 'Instale o script na cidade, se for usar o apelido automático (o passo a passo aparece na página).'],
  },
  actions: {
    what: 'Contador de ações: pequenas, médias e grandes, com vitória ou derrota e ranking.',
    steps: ['Ajuste os tamanhos de ação e o máximo de pessoas de cada uma.', 'Publique o painel Registrar ação.', 'No Discord: crie a ação, os membros entram pelo botão e no fim marcam Vitória ou Derrota.'],
  },
  farm: {
    what: 'Cada membro tem um canal de farm. Ele manda o que farmou com print e a equipe confere.',
    steps: ['Crie os itens de farm e a meta do período.', 'Escolha a categoria onde os canais são criados e os cargos que conferem.', 'Publique o painel. Cada membro abre o canal dele pelo botão.'],
  },
  chest: {
    what: 'Registro de baú: o que entrou e saiu, com estoque e histórico.',
    steps: ['Crie os produtos do baú (ou deixe o membro escrever o nome).', 'Escolha o canal dos registros.', 'Publique o painel com Colocar e Retirar.'],
  },
  sales: {
    what: 'Vendas da facção: faturamento, ranking de vendedores e histórico.',
    steps: ['Cadastre os produtos e os preços.', 'Escolha o canal dos registros e se desconta do baú.', 'Publique o painel Registrar venda.'],
  },
  messages: {
    what: 'Crie mensagens e embeds com prévia, envie, agende e salve modelos.',
    steps: ['Monte a mensagem no editor (título, texto, imagem, botões).', 'Escolha o canal.', 'Clique em Enviar ou Agendar.'],
  },
  announcements: {
    what: 'Anúncios em vários canais de uma vez, agora ou agendados.',
    steps: ['Escreva o anúncio.', 'Escolha os canais e quem marcar (@everyone, um cargo).', 'Envie agora ou escolha data e hora.'],
  },
  'auto-messages': {
    what: 'Mensagens que o bot manda sozinho em dias e horários certos, ou de tempos em tempos.',
    steps: ['Clique em Nova mensagem automática.', 'Escreva a mensagem e escolha o canal.', 'Escolha os dias e o horário (ou o intervalo) e salve.'],
  },
  notifications: {
    what: 'Avisa no Discord quando sai vídeo no YouTube ou quando alguém entra ao vivo na Twitch.',
    steps: ['Cole o link do canal do YouTube ou o nome na Twitch.', 'Escolha o canal do Discord e quem marcar.', 'Salve. O bot confere de tempos em tempos.'],
  },
  ai: {
    what: 'Assistente com Claude: responde dúvidas, analisa mensagens e ajuda a equipe.',
    steps: ['Escolha os canais onde a IA responde.', 'Escreva as instruções (o que ela sabe sobre o servidor e como deve falar).', 'Ajuste o limite de uso por dia e salve.'],
    tips: ['A chave da API fica no .env do bot (ANTHROPIC_API_KEY).'],
  },
  'custom-commands': {
    what: 'Comandos próprios (ex.: !regras) e respostas automáticas a palavras.',
    steps: ['Clique em Novo comando.', 'Escolha o gatilho (ex.: !regras) e a resposta.', 'Salve. Já funciona no Discord.'],
  },
  logs: {
    what: 'Registro dos eventos do servidor e envio para canais por tipo.',
    steps: ['Para cada tipo de evento, escolha o canal do Discord.', 'Salve. Os eventos também ficam guardados aqui.'],
  },
  audit: {
    what: 'Quem mudou o quê no painel, quando e com os valores antes e depois.',
    steps: ['Use os filtros para achar uma mudança.', 'Clique na linha para ver os detalhes.'],
  },
  permissions: {
    what: 'Quais cargos podem acessar cada área do painel deste servidor.',
    steps: ['Para cada área, escolha os cargos que podem entrar.', 'Salve. Quem tem o cargo entra no painel com o Discord.'],
    tips: ['Administradores do servidor sempre têm acesso.'],
  },
  status: { what: 'Como o bot está agora: online, servidores, memória e versão.', steps: ['Confira se a versão do bot e do painel são iguais.', 'Se aparecer aviso de versão, atualize o bot na Discloud.'] },
  system: { what: 'Registro de segurança do site: logins, tentativas negadas e bloqueios.', steps: ['Confira se há logins que você não reconhece.', 'Muitas tentativas negadas podem ser alguém tentando entrar: troque a senha.'] },
  'bot-servers': { what: 'Todos os servidores em que o bot está.', steps: ['Veja dono, membros e quando o bot entrou.', 'Tire o bot de servidores que não devem usar ele.'] },
  bots: { what: 'Outros bots ligados a este sistema, com todos os recursos.', steps: ['Crie o bot no Discord Developer Portal e copie o token.', 'Cole o token aqui e clique em Conectar.', 'Use o link de convite para colocar o bot no servidor.'] },
  clients: { what: 'Contas da Área do Cliente (login e senha) de quem comprou o bot.', steps: ['Clique em Novo cliente, escolha usuário, senha, bot e plano.', 'Marque os módulos que o cliente pode usar e a validade.', 'Mande o login para o cliente. Ele entra em /cliente.'], tips: ['Quem compra pela loja ganha a conta sozinho.'] },
  'sales-page': { what: 'A página pública /vendas do seu site.', steps: ['Edite os textos, os planos e os preços.', 'Coloque o link do seu servidor de vendas.', 'Salve e abra /vendas para conferir.'] },
  portal: { what: 'Sua conta: plano, validade e os servidores do seu bot.', steps: ['Clique num servidor para configurar o bot.', 'Fique de olho na validade. Para renovar, compre o plano de novo.'] },
  central: { what: 'O resumo do seu negócio: vendas, dinheiro, tarefas e avisos.', steps: ['Defina a meta do mês no cartão Meta.', 'Clique no sino para ver os avisos (vendas, entregas, vencimentos).', 'Use o menu da Central para vendas, financeiro, tarefas e projetos.'], tips: ['Instale como app (botão Instalar app) para abrir direto no celular.'] },
  'central-sales': { what: 'Vendas e clientes do seu negócio.', steps: ['Cadastre o cliente e a venda (valor, entrada e final).', 'Marque cada pagamento quando receber: entra sozinho no financeiro.', 'Vendas da loja entram sozinhas, já pagas.'] },
  'central-finance': { what: 'Entradas e saídas mês a mês.', steps: ['Lance as saídas (hospedagem, anúncios).', 'Troque o mês para comparar.', 'Baixe o CSV para planilha.'] },
  'central-tasks': { what: 'Pedidos e tarefas em três colunas.', steps: ['Crie a tarefa e ligue a um projeto, venda ou cliente.', 'Arraste ou mude a situação: A fazer, Fazendo, Feito.'] },
  'central-projects': { what: 'Áreas do seu negócio: bots, sites, cidade FiveM.', steps: ['Crie um projeto para cada área.', 'Ligue vendas, clientes e tarefas ao projeto.'] },
  'central-support': { what: 'Tickets que as pessoas abrem no site DRN Suporte (/suporte), com nome, projeto ou empresa, contato e a mensagem.', steps: ['Quando chega um ticket, o sino avisa. Ele aparece em "Esperando você".', 'Clique no ticket, leia e escreva a resposta. A pessoa vê no link do ticket dela.', 'Se ela responder, o ticket volta para "Esperando você".', 'Resolvido? Clique em Encerrar.'], tips: ['O botão Link copia o endereço do ticket, se a pessoa perder.', 'Use o contato (e-mail, WhatsApp ou Discord) para avisar que respondeu.'] },
  prefs: { what: 'Tema do painel e do site, e contas para entrar sem senha.', steps: ['Em Aparência, escolha a cor, o fundo, os cantos e a letra. Muda na hora.', 'Em Contas conectadas, clique em Conectar e entre com a sua conta Google, GitHub, Microsoft ou Discord.', 'Na próxima vez, use "Entrar com..." na tela de login.'], tips: ['O tema fica salvo só neste navegador.'] },
  chatbots: { what: 'Bots que respondem sozinhos no site, no WhatsApp e no Instagram, com menu, respostas prontas e IA.', steps: ['Clique em Novo bot, dê o nome do negócio e escolha o cliente (ou deixe sem cliente se for seu).', 'Abra o bot e escreva as respostas, as informações para a IA e escolha a cor.', 'Na aba Canais, copie o código do site ou o link do chat e mande para o cliente.', 'Quando alguém pedir um atendente, a conversa aparece em Conversas e no sino.'], tips: ['O cliente entra em /cliente com o login dele e edita o bot sozinho.', 'WhatsApp e Instagram usam a API oficial da Meta: o passo a passo está na aba Canais.'] },
  chatbot: { what: 'Configuração e conversas de um bot de atendimento.', steps: ['Respostas: escreva a boas-vindas, os botões do menu e as palavras-chave.', 'IA: cole tudo sobre o negócio (preços, endereço, entrega, pagamento). Ela só responde com isso.', 'Aparência: cor, título e horário de atendimento.', 'Canais: copie o código para o site ou o link do chat. WhatsApp e Instagram têm passo a passo.', 'Conversas: responda quem pediu um atendente. Depois clique em Devolver ao bot ou Encerrar.'], tips: ['Use o botão Testar o chat para ver como o cliente vê.'] },
  'central-deliveries': { what: 'Todos os bots entregues pela loja: cliente, plano, servidor e validade.', steps: ['Veja quem está ativo, aguardando ou vencido.', 'Use +30 dias para dar mais tempo, Pausar para cortar o acesso e Reaplicar visual se o bot perdeu nome ou foto.'] },
  'central-notifications': { what: 'Todos os avisos da Central.', steps: ['Clique num aviso para abrir o que ele fala.', 'Ative os avisos no navegador para ser avisado mesmo com a Central em outra aba.'] },
};

const STORE = 'drn:help-seen';
const seen = () => { try { return new Set(JSON.parse(localStorage.getItem(STORE) || '[]')); } catch { return new Set(); } };

export const hasTutorial = (page) => !!T[page];

export function openTutorial(page, title) {
  const t = T[page];
  if (!t) return;
  const s = seen(); s.add(page);
  try { localStorage.setItem(STORE, JSON.stringify([...s])); } catch { /* sem armazenamento */ }
  modal({
    title: `Como usar: ${title}`,
    body: html`<div class="tutorial">
      <p class="tutorial-what">${t.what}</p>
      <ol class="tutorial-steps">${t.steps.map((x, i) => html`<li><span class="n">${i + 1}</span><span>${x}</span></li>`)}</ol>
      ${t.tips?.length ? html`<div class="callout" style="margin-top:14px">${ic('bulb')} <div>${t.tips.map((x) => html`<div>${x}</div>`)}</div></div>` : ''}
    </div>`,
    actions: [{ label: 'Entendi', class: 'btn-primary' }],
  });
}

/** Coloca o botão "Como usar" no topo da página. Na primeira visita ele pisca para chamar atenção. */
export function addHelpButton(root, page, title) {
  if (!T[page]) return;
  const head = root.querySelector('.page-head');
  if (!head || head.querySelector('.help-btn')) return;
  let group = head.querySelector('.btn-group');
  if (!group) { group = document.createElement('div'); group.className = 'btn-group'; head.appendChild(group); }
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `btn btn-ghost btn-sm help-btn${seen().has(page) ? '' : ' pulse'}`;
  btn.innerHTML = `${String(ic('help'))} Como usar`;
  btn.addEventListener('click', () => { btn.classList.remove('pulse'); openTutorial(page, title); });
  group.prepend(btn);
}
