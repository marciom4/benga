#!/usr/bin/env bash
# Instalação automática no Raspberry Pi (ou qualquer Debian/Ubuntu).
# Uso, dentro da pasta do projeto:  bash scripts/install-raspberry.sh
# Pode ser executado de novo a qualquer momento (para atualizar ou reconfigurar).
set -euo pipefail

cd "$(dirname "$0")/.."
APP_DIR="$(pwd)"
SERVICE=discord-bot
PORT_DEFAULT=3000

green() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m%s\033[0m\n' "$*"; }
die() { printf '\033[1;31mErro: %s\033[0m\n' "$*" >&2; exit 1; }
ask() { local prompt="$1" default="${2:-}" reply; read -r -p "$prompt${default:+ [$default]}: " reply; printf '%s' "${reply:-$default}"; }
ask_secret() { local reply; read -r -s -p "$1: " reply; echo >&2; printf '%s' "$reply"; }
yes_no() { local r; read -r -p "$1 (s/n) [${2:-s}]: " r; r="${r:-${2:-s}}"; [[ "$r" =~ ^[sSyY] ]]; }

# Edits one KEY=value line of .env (creates it if missing), safely handling any characters.
set_env() {
  node -e '
    const fs = require("fs");
    const [key, value] = process.argv.slice(1);
    const lines = fs.existsSync(".env") ? fs.readFileSync(".env", "utf8").replace(/\n+$/, "").split("\n") : [];
    const i = lines.findIndex((l) => l.startsWith(key + "="));
    if (i >= 0) lines[i] = `${key}=${value}`; else lines.push(`${key}=${value}`);
    fs.writeFileSync(".env", lines.join("\n") + "\n", { mode: 0o600 });
  ' "$1" "$2"
}
get_env() { [ -f .env ] && grep -E "^$1=" .env | head -1 | cut -d= -f2- || true; }

[ "$(id -u)" -eq 0 ] && die "rode sem sudo: bash scripts/install-raspberry.sh (o script pede a senha quando precisar)."
[ -f package.json ] || die "execute dentro da pasta do projeto (onde está o package.json)."
case "$(uname -m)" in
  aarch64|x86_64) ;;
  *) die "sistema $(uname -m) não suportado. No Raspberry Pi, instale o Raspberry Pi OS 64-bit." ;;
esac

# ───────────────────────── 1. Pacotes do sistema ─────────────────────────
green "1/7 Instalando pacotes do sistema"
sudo apt-get update -y
sudo apt-get install -y curl ca-certificates build-essential python3 sqlite3

# ───────────────────────── 2. Node.js ─────────────────────────
green "2/7 Verificando o Node.js"
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [ "$NODE_MAJOR" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
echo "Node $(node -v)"

# ───────────────────────── 3. Dependências ─────────────────────────
green "3/7 Instalando dependências do projeto"
npm install --omit=dev --no-audit --no-fund

# ───────────────────────── 4. Configuração (.env) ─────────────────────────
green "4/7 Configuração"
[ -f .env ] || cp .env.example .env
chmod 600 .env

if [ -z "$(get_env DISCORD_TOKEN)" ] || yes_no "Já existe uma configuração. Deseja digitar os dados do Discord novamente?" n; then
  echo "Pegue estes dados em https://discord.com/developers/applications"
  set_env DISCORD_CLIENT_ID "$(ask 'Application ID (Client ID)' "$(get_env DISCORD_CLIENT_ID)")"
  set_env DISCORD_TOKEN "$(ask_secret 'Token do bot (aba Bot; não aparece enquanto digita)')"
  set_env DISCORD_CLIENT_SECRET "$(ask_secret 'Client Secret (aba OAuth2; não aparece enquanto digita)')"
  set_env OWNER_IDS "$(ask 'Seu ID de usuário do Discord (opcional)' "$(get_env OWNER_IDS)")"
  set_env DEV_GUILD_ID "$(ask 'ID do servidor de testes (opcional, comandos aparecem na hora)' "$(get_env DEV_GUILD_ID)")"
fi
[ -n "$(get_env SESSION_SECRET)" ] || set_env SESSION_SECRET "$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")"
PORT=$(get_env PORT); PORT="${PORT:-$PORT_DEFAULT}"

# ───────────────────────── 5. Acesso ao painel ─────────────────────────
green "5/7 Acesso ao painel pela internet"
echo "O Tailscale Funnel cria um endereço HTTPS fixo e grátis (ex.: https://botpi.xxxx.ts.net),"
echo "sem domínio e sem abrir portas no roteador. Você só precisa de uma conta grátis em tailscale.com."
if yes_no "Usar o Tailscale Funnel?" s; then
  command -v tailscale >/dev/null || curl -fsSL https://tailscale.com/install.sh | sh
  echo
  warn "Se aparecer um link abaixo, abra-o no navegador e faça login para conectar o Raspberry Pi."
  sudo tailscale up
  warn "Se aparecer um link para ativar o Funnel, abra-o e confirme."
  sudo tailscale funnel --bg "$PORT"
  TS_NAME=$(tailscale status --json | node -e 'let s="";process.stdin.on("data",(d)=>s+=d).on("end",()=>console.log(JSON.parse(s).Self.DNSName.replace(/\.$/,"")))')
  [ -n "$TS_NAME" ] || die "não foi possível obter o endereço do Tailscale."
  set_env BASE_URL "https://$TS_NAME"
  set_env HOST 127.0.0.1
  set_env TRUST_PROXY true
else
  set_env BASE_URL "$(ask 'Endereço público do painel, sem barra no final' "$(get_env BASE_URL)")"
fi
BASE_URL=$(get_env BASE_URL)

# ───────────────────────── 6. Verificação e serviço ─────────────────────────
green "6/7 Verificando o projeto"
npm run check

green "7/7 Configurando início automático e backup diário"
sudo tee /etc/systemd/system/$SERVICE.service >/dev/null <<UNIT
[Unit]
Description=Bot de Discord e painel web
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$APP_DIR
ExecStart=$(command -v node) src/index.js
Environment=NODE_ENV=production
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable $SERVICE >/dev/null 2>&1
sudo systemctl restart $SERVICE

mkdir -p "$HOME/backups"
DB_PATH=$(get_env DATABASE_PATH); DB_PATH="${DB_PATH:-./data/bot.sqlite}"
CRON_LINE="0 4 * * * cd '$APP_DIR' && sqlite3 '$DB_PATH' \".backup '$HOME/backups/bot-\$(date +\\%F).sqlite'\" && find '$HOME/backups' -name 'bot-*.sqlite' -mtime +14 -delete # discord-bot-backup"
( crontab -l 2>/dev/null | grep -v 'discord-bot-backup' || true; echo "$CRON_LINE" ) | crontab -

sleep 4
if systemctl is-active --quiet $SERVICE; then STATUS="rodando"; else STATUS="com problema (veja os logs abaixo)"; fi

cat <<DONE

────────────────────────────────────────────────────────────
  Pronto! O bot está $STATUS e vai iniciar sozinho sempre que o Pi ligar.

  Painel:  $BASE_URL

  ÚLTIMO PASSO no Discord Developer Portal → sua aplicação → OAuth2 → Redirects:
  adicione exatamente:
      $BASE_URL/auth/callback

  Comandos úteis:
    Ver logs ao vivo:   journalctl -u $SERVICE -f
    Reiniciar o bot:    sudo systemctl restart $SERVICE
    Parar o bot:        sudo systemctl stop $SERVICE
    Backups diários:    $HOME/backups (mantém 14 dias)
────────────────────────────────────────────────────────────
DONE
