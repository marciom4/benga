'use strict';

/**
 * Página pública /vendas (para vender o bot). O conteúdo fica no banco do bot (tabela site_content)
 * e só o dono edita, pelo painel.
 */
const { z } = require('zod');
const { get } = require('../database');

const KEY = 'sales_page';
const url = z.string().trim().max(300).refine((v) => v === '' || /^(https?:\/\/|\/|#)/.test(v), 'Link inválido: comece com https:// ou /.');
const text = (max) => z.string().trim().max(max);

const schema = z.object({
  enabled: z.boolean(),
  headline: text(120).min(3),
  subtitle: text(400),
  badge: text(60),
  ctaText: text(40),
  ctaUrl: url,
  highlights: z.array(text(80)).max(8),
  features: z.array(z.object({ icon: text(8), title: text(60).min(1), text: text(240) })).max(24),
  plans: z.array(z.object({
    name: text(40).min(1), price: text(30), period: text(30), description: text(160),
    features: z.array(text(100)).max(15), highlight: z.boolean(), buttonText: text(40), buttonUrl: url,
  })).max(6),
  extras: z.array(z.object({ name: text(60).min(1), price: text(40) })).max(20),
  terms: z.array(text(160)).max(10),
  steps: z.array(z.object({ title: text(60).min(1), text: text(200) })).max(6),
  faq: z.array(z.object({ q: text(160).min(1), a: text(800) })).max(20),
  contact: z.object({ discord: url, whatsapp: text(30), instagram: text(60), email: z.union([z.literal(''), z.string().trim().email().max(120)]) }),
  footerNote: text(300),
});

const DEFAULT = Object.freeze({
  enabled: true,
  badge: 'Bot completo para Discord e FiveM',
  headline: 'O bot que organiza a sua cidade e o seu servidor',
  subtitle: 'Tickets, set automático, whitelist, farm, baú, vendas, ações, proteção contra raid, níveis, sorteios e IA. Tudo num painel web em português, com o nome e a foto do seu bot.',
  ctaText: 'Quero o meu bot',
  ctaUrl: '',
  highlights: ['Pagamento único', 'Sem mensalidade obrigatória', 'Bot com o seu nome e foto', 'Painel web em português'],
  features: [
    { icon: '🎫', title: 'Tickets e atendimento', text: 'Painéis com categorias, perguntas, transcript e avaliação do atendimento.' },
    { icon: '🪪', title: 'Set e whitelist', text: 'Formulários com aprovação da equipe, cargo e apelido automáticos (ex.: PRO | Nome).' },
    { icon: '🏙️', title: 'Integração com FiveM', text: 'Apelido com o ID da cidade, liberação de whitelist e embed com jogadores, connect e próximo RR.' },
    { icon: '🌿', title: 'Farm com meta', text: 'Canal de farm para cada membro, registro com print, aprovação e ranking do período.' },
    { icon: '📦', title: 'Baú e estoque', text: 'Quem colocou e quem tirou, estoque atualizado e histórico completo.' },
    { icon: '💰', title: 'Vendas da facção', text: 'Faturamento, comissão, ranking de vendedores, compradores e planilha.' },
    { icon: '⚔️', title: 'Ações', text: 'Ações pequenas, médias e grandes, com vagas, vitória, derrota e placar.' },
    { icon: '🛡️', title: 'Proteção', text: 'Anti-raid, anti-nuke, filtro automático, captcha e backup do servidor.' },
    { icon: '🤖', title: 'IA integrada', text: 'Responde dúvidas no chat e ajuda a equipe a analisar mensagens.' },
    { icon: '⭐', title: 'Níveis e sorteios', text: 'XP por mensagem e por call, cargos de recompensa e sorteios com requisitos.' },
    { icon: '📊', title: 'Estatísticas', text: 'Atividade, tempo em call da equipe, convites e logs de tudo.' },
    { icon: '🔐', title: 'Painel seguro', text: 'Login com Discord, acesso por cargo, auditoria e área do cliente.' },
  ],
  plans: [
    { name: 'Basic', price: 'R$ 29,90', period: 'pagamento único', description: 'O essencial para organizar o seu servidor.', features: ['Boas-vindas e despedidas', 'Sistema de tickets', 'Moderação automática', 'Sistema de sugestões', 'Sistema de anúncios', 'Cargos automáticos', 'Sistema de enquetes', 'Comandos personalizados', 'Mensagens em embed', 'Informações de usuários e servidor'], highlight: false, buttonText: 'Quero o Basic', buttonUrl: '' },
    { name: 'Pro', price: 'R$ 59,90', period: 'pagamento único', description: 'Todos os recursos do Basic, mais:', features: ['Sistema de sorteios', 'Sistema de níveis e XP', 'Ranking de membros', 'Economia virtual', 'Loja de recompensas virtuais', 'Sistema de advertências', 'Logs completos do servidor', 'Sistema de verificação', 'Formulários personalizados', 'Sistema de avaliações', 'Contador de membros', 'Banco de dados SQLite'], highlight: false, buttonText: 'Quero o Pro', buttonUrl: '' },
    { name: 'Premium', price: 'R$ 99,90', period: 'pagamento único', description: 'Todos os recursos do Pro, mais:', features: ['Painel administrativo', 'Sistema de estoque', 'Sistema de eventos', 'Sistema de inscrições', 'Gerenciamento de equipes', 'Registro de membros', 'Sistema de metas', 'Sistema de relatórios', 'Histórico de movimentações', 'Permissões avançadas', 'Backups do banco de dados', 'Identidade visual personalizada', 'Até 3 sistemas exclusivos', 'Suporte por 30 dias'], highlight: true, buttonText: 'Quero o Premium', buttonUrl: '' },
    { name: 'Exclusive', price: 'R$ 149,90', period: 'a partir de · pagamento único', description: 'Desenvolvimento totalmente personalizado.', features: ['Dashboard web administrativo', 'Integrações com APIs', 'Sistemas exclusivos', 'Automações avançadas', 'Identidade visual exclusiva', 'Código-fonte completo', 'Suporte por 60 dias'], highlight: false, buttonText: 'Pedir orçamento', buttonUrl: '' },
  ],
  extras: [
    { name: 'Hospedagem 24/7', price: 'A partir de R$ 9,90/mês' },
    { name: 'Hospedagem + manutenção', price: 'R$ 19,90/mês' },
    { name: 'Comando adicional', price: 'R$ 5,00' },
    { name: 'Sistema adicional', price: 'A partir de R$ 15,00' },
    { name: 'Criação de servidor Discord', price: 'R$ 29,90' },
    { name: 'Dashboard web adicional', price: 'A partir de R$ 49,90' },
    { name: 'Personalização visual', price: 'R$ 9,90' },
  ],
  terms: [
    '50% na contratação e 50% na entrega.',
    'Pagamento único pelo desenvolvimento.',
    'Hospedagem opcional.',
    'Sem mensalidade obrigatória.',
    'Valores sujeitos à complexidade do projeto.',
    'Funcionalidades e prazo confirmados antes da contratação.',
  ],
  steps: [
    { title: 'Chame no Discord', text: 'Conte como é o seu servidor ou a sua cidade.' },
    { title: 'Escolha o plano', text: 'Funcionalidades e prazo são confirmados antes. Você paga 50% para começar.' },
    { title: 'Receba o bot', text: 'Paga os outros 50% na entrega e recebe o bot com o nome e a foto que quiser.' },
    { title: 'Configure no painel', text: 'Ligue só o que vai usar. A gente ajuda na primeira vez.' },
  ],
  faq: [
    { q: 'Preciso saber programar?', a: 'Não. Tudo é configurado pelo painel web, com botões e listas.' },
    { q: 'O bot fica online o tempo todo?', a: 'Sim. Ele roda 24 horas em hospedagem própria.' },
    { q: 'Posso escolher o nome e a foto do bot?', a: 'Sim. O bot é seu, com o nome e a foto que você quiser.' },
    { q: 'Funciona com a minha base de FiveM?', a: 'Funciona com vRP (Creative e vRPex), QBCore, ESX e também sem framework.' },
    { q: 'Perco as configurações quando o bot atualiza?', a: 'Não. O banco de dados tem cópia automática e volta sozinho depois de cada atualização.' },
  ],
  contact: { discord: '', whatsapp: '', instagram: '', email: '' },
  footerNote: '',
});

function load() {
  try {
    const row = get().prepare('SELECT value FROM site_content WHERE key = ?').get(KEY);
    if (!row) return structuredClone(DEFAULT);
    const saved = JSON.parse(row.value);
    // Planos do modelo antigo (todos "Consulte") viram a tabela de preços nova.
    if (Array.isArray(saved.plans) && saved.plans.every((p) => !p.price || p.price === 'Consulte')) delete saved.plans;
    const r = schema.safeParse({ ...structuredClone(DEFAULT), ...saved });
    return r.success ? r.data : structuredClone(DEFAULT);
  } catch {
    return structuredClone(DEFAULT);
  }
}

class SalesPageError extends Error {}

function save(input) {
  const r = schema.safeParse(input);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new SalesPageError(`${i.path.join(' → ') || 'Conteúdo'}: ${i.message}`);
  }
  get().prepare(`INSERT INTO site_content (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).run(KEY, JSON.stringify(r.data), Date.now());
  return r.data;
}

/** O que a página pública recebe. Desligada, só avisa. */
function publicContent() {
  const c = load();
  return c.enabled ? c : { enabled: false };
}

module.exports = { load, save, publicContent, DEFAULT, SalesPageError };
