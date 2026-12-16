// Página inicial: recursos por tema e números reais da API pública (nada inventado).
import { icon } from './icons.js';

const fmt = (n) => new Intl.NumberFormat('pt-BR', { notation: n >= 10000 ? 'compact' : 'standard' }).format(Number(n) || 0);
const $ = (s) => document.querySelector(s);

const TOPICS = [
  { id: 'atendimento', label: 'Atendimento', icon: 'headset', items: [
    ['ticket', 'Tickets com central', 'Painéis com categorias, perguntas iniciais e uma central de botões para a equipe: assumir, transferir, saudar, chamar, mover e renomear.'],
    ['cart', 'Loja com Pix', 'Vitrine de produtos no Discord. O cliente abre um canal de compra, manda o comprovante e recebe o cargo quando a equipe confirma.'],
    ['file', 'Transcript e avaliação', 'Cada ticket fechado gera uma cópia da conversa e o membro avalia o atendimento de 1 a 5 estrelas.'],
    ['bulb', 'Sugestões', 'Membros sugerem, a comunidade vota e a equipe aprova ou recusa com o motivo.'],
    ['zap', 'Respostas prontas', 'Mensagens prontas para a equipe responder rápido, editáveis no painel.'],
    ['activity', 'Relatórios', 'Tempo médio de atendimento, avaliações, faturamento da loja e planilhas para baixar.'],
  ] },
  { id: 'membros', label: 'Membros e cargos', icon: 'users', items: [
    ['idcard', 'Set automático', 'A pessoa preenche nome, ID e cargo. Aprovado, o bot dá o cargo e troca o apelido para "TAG | Nome".'],
    ['clipboard', 'Registro e formulários', 'Formulários com perguntas, aprovação da equipe e pedidos de ausência com volta automática do cargo.'],
    ['tag', 'Cargos', 'Cargos automáticos ao entrar, painéis de cargos por botão ou menu e cargos temporários.'],
    ['trophy', 'Níveis e XP', 'XP por mensagem e por tempo em call, cargos de recompensa e ranking público.'],
    ['users', 'Rastreio de convites', 'Veja quem convidou cada membro e o ranking de quem mais trouxe gente.'],
    ['message', 'Boas-vindas', 'Mensagens de entrada e saída personalizadas, com imagem e menções.'],
  ] },
  { id: 'seguranca', label: 'Segurança', icon: 'shield', items: [
    ['shield', 'Anti-raid', 'Detecta entrada em massa de contas e fecha o servidor sozinho até a equipe liberar.'],
    ['lock', 'Anti-nuke', 'Pune quem tenta apagar canais, cargos ou banir em massa, mesmo sendo da equipe.'],
    ['checklist', 'Captcha', 'Verificação com imagem para barrar contas falsas e bots.'],
    ['hammer', 'Moderação', 'Advertências com punição automática, casos numerados, logs e aviso por DM.'],
    ['zap', 'Filtro automático', 'Bloqueia convites, links, spam, palavrões e excesso de maiúsculas ou menções.'],
    ['archive', 'Backup do servidor', 'Guarda cargos, canais e permissões e recria só o que sumiu depois de um ataque.'],
  ] },
  { id: 'cidade', label: 'Cidade e facção', icon: 'map', items: [
    ['checklist', 'Whitelist', 'Perguntas com correção automática. Aprovado no Discord, liberado na cidade.'],
    ['map', 'Integração FiveM', 'Apelido automático com ID e nome do personagem e status da cidade sempre atualizado.'],
    ['sprout', 'Farm com meta', 'Canal de farm para cada membro, registro com print, aprovação e ranking do período.'],
    ['box', 'Baú', 'Quem colocou e quem tirou, estoque atualizado e histórico completo.'],
    ['dollar', 'Vendas da facção', 'Faturamento, comissão, ranking de vendedores e baixa automática no baú.'],
    ['sword', 'Ações', 'Ações pequenas, médias e grandes com vagas, vitória, derrota e placar.'],
  ] },
  { id: 'comunidade', label: 'Engajamento', icon: 'heart', items: [
    ['gift', 'Sorteios', 'Botão de participar, requisitos de cargo e nível, e sorteio automático no fim.'],
    ['mic', 'Calls temporárias', 'O membro cria a própria call, que some quando esvazia. Também tem contadores no nome dos canais.'],
    ['star', 'Destaques', 'Mensagens com bastante estrela vão para um canal de destaques.'],
    ['calendar', 'Aniversários', 'Parabéns automático no dia e um cargo especial por 24 horas.'],
    ['dollar', 'Economia', 'Moedas, daily, trabalho, ranking e loja de cargos.'],
    ['bell', 'YouTube e Twitch', 'Aviso automático de vídeo novo e de live começando.'],
  ] },
  { id: 'automacao', label: 'Automação e IA', icon: 'sparkles', items: [
    ['sparkles', 'IA integrada', 'Responde dúvidas no chat com as regras do servidor e ajuda a equipe a analisar mensagens.'],
    ['clock', 'Mensagens programadas', 'Envie mensagens em dias e horários certos, ou a cada X horas.'],
    ['terminal', 'Comandos personalizados', 'Crie respostas para palavras e comandos direto no painel.'],
    ['megaphone', 'Anúncios', 'Editor visual de embeds com prévia, botões e envio para vários canais.'],
    ['list', 'Logs completos', 'Entradas, saídas, mensagens apagadas, cargos e mudanças do painel, cada um no seu canal.'],
    ['bot', 'Vários bots', 'Um painel só para controlar vários bots, cada um com o seu nome e foto.'],
  ] },
];

const tabs = $('#feature-tabs');
const grid = $('#features');
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function show(id) {
  const topic = TOPICS.find((t) => t.id === id) || TOPICS[0];
  tabs.querySelectorAll('button').forEach((b) => { const on = b.dataset.id === topic.id; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
  grid.classList.remove('fade-in');
  grid.innerHTML = topic.items.map(([ic, title, text]) => `<article><div class="ico">${icon(ic)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p></article>`).join('');
  void grid.offsetWidth;
  grid.classList.add('fade-in');
}

if (tabs && grid) {
  tabs.innerHTML = TOPICS.map((t) => `<button type="button" role="tab" data-id="${t.id}">${icon(t.icon)}${esc(t.label)}</button>`).join('');
  tabs.addEventListener('click', (e) => { const b = e.target.closest('button[data-id]'); if (b) show(b.dataset.id); });
  show(TOPICS[0].id);
}

async function loadStats() {
  try {
    const res = await fetch('/api/public/stats', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(String(res.status));
    const s = await res.json();
    for (const el of document.querySelectorAll('[data-stat]')) el.textContent = fmt(s[el.dataset.stat]);
    if (!s.guilds) $('#stats')?.classList.add('hidden');
    const dot = $('#status-dot');
    dot.className = `status-dot ${s.online ? 'on' : 'off'}`;
    $('#status-text').textContent = s.online ? 'Bot online agora' : 'Bot offline no momento';
    if (s.brandName) {
      $('#brand-name').textContent = s.brandName;
      document.querySelectorAll('.brand-text').forEach((el) => { el.textContent = s.brandName; });
      document.title = `${s.brandName} — Bot completo para Discord e FiveM`;
    }
    if (s.avatar) {
      $('#brand-avatar').src = s.avatar;
      document.querySelectorAll('.dc-av').forEach((img) => { img.src = s.avatar; });
    }
  } catch {
    $('#status-text').textContent = 'Bot completo para Discord e FiveM';
    $('#status-dot').className = 'status-dot on';
    $('#stats')?.classList.add('hidden');
  }
}

loadStats();
setInterval(loadStats, 60_000);
