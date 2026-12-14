-- DRN Bridge: liga a cidade ao bot do Discord.
-- Envia o ID e o nome de cada jogador (o bot troca o apelido no Discord), o número de jogadores
-- (para o embed de status) e recebe pedidos do bot (ex.: liberar a whitelist de quem foi aprovado).

local VERSION = "1.0.0"
Config.SyncInterval = math.max(10, tonumber(Config.SyncInterval) or 20)
local cache = {}      -- source -> "id|nome" já enviado
local busy = false

local function log(msg)
  print(("^2[DRN]^7 %s"):format(msg))
end

local function post(action, data, cb)
  data = data or {}
  data.token = Config.Token
  PerformHttpRequest(Config.ApiUrl .. "/" .. action, function(status, body)
    local ok, decoded = pcall(json.decode, body or "")
    if not ok then decoded = nil end
    if status ~= 200 and Config.Debug then
      log(("Erro %s em %s: %s"):format(tostring(status), action, decoded and decoded.error or tostring(body)))
    end
    if cb then cb(status, decoded) end
  end, "POST", json.encode(data), { ["Content-Type"] = "application/json" })
end

local function discordOf(src)
  for _, id in ipairs(GetPlayerIdentifiers(src)) do
    if id:sub(1, 8) == "discord:" then return id:sub(9) end
  end
  return nil
end

-- ─────────────── Framework: ID e nome do personagem ───────────────

local fw = Config.Framework
local vRP, QBCore, ESX

local function pick(t, keys)
  if type(t) ~= "table" then return nil end
  for _, k in ipairs(keys) do
    if t[k] ~= nil and t[k] ~= "" then return tostring(t[k]) end
  end
  return nil
end

local function fullName(first, last)
  if first and last then return first .. " " .. last end
  return first or last
end

CreateThread(function()
  if fw == "creative" or fw == "vrpex" then
    local Proxy = module("vrp", "lib/Proxy")
    vRP = Proxy.getInterface("vRP")
  elseif fw == "qbcore" then
    QBCore = exports["qb-core"]:GetCoreObject()
  elseif fw == "esx" then
    ESX = exports["es_extended"]:getSharedObject()
  end
end)

local manual = {} -- definido por exports["drn_bridge"]:SetIdentity(source, id, nome)

local function identityOf(src)
  if manual[src] then return manual[src].id, manual[src].name end
  if fw == "creative" and vRP then
    local passport = vRP.Passport(src)
    if not passport then return nil end
    local idt = vRP.Identity(passport)
    return tostring(passport), fullName(pick(idt, { "Name", "name", "firstname" }), pick(idt, { "Lastname", "name2", "lastname", "Name2" }))
  elseif fw == "vrpex" and vRP then
    local uid = vRP.getUserId(src)
    if not uid then return nil end
    local idt = vRP.getUserIdentity(uid)
    return tostring(uid), fullName(pick(idt, { "name", "Name" }), pick(idt, { "firstname", "name2", "lastname" }))
  elseif fw == "qbcore" and QBCore then
    local p = QBCore.Functions.GetPlayer(src)
    if not p then return nil end
    local d = p.PlayerData
    local id = Config.QBCoreUseCitizenId and d.citizenid or (d.cid or d.citizenid)
    return tostring(id), fullName(pick(d.charinfo, { "firstname" }), pick(d.charinfo, { "lastname" }))
  elseif fw == "esx" and ESX then
    local x = ESX.GetPlayerFromId(src)
    if not x then return nil end
    return tostring(src), x.getName and x.getName() or GetPlayerName(src)
  end
  if fw == "standalone" then return tostring(src), GetPlayerName(src) end
  return nil
end

-- ─────────────── Sincronização ───────────────

local function sync()
  if busy then return end
  local changed, online = {}, {}
  for _, s in ipairs(GetPlayers()) do
    local src = tonumber(s)
    local discord = discordOf(src)
    if discord then
      online[#online + 1] = discord
      local ok, id, name = pcall(identityOf, src)
      if ok and id then
        local key = id .. "|" .. (name or "")
        if cache[src] ~= key then
          changed[#changed + 1] = { discord = discord, id = id, name = name, _src = src, _key = key }
        end
      end
    end
  end
  if #changed == 0 then return end
  busy = true
  local payload = {}
  for i, p in ipairs(changed) do payload[i] = { discord = p.discord, id = p.id, name = p.name } end
  post("identity", { players = payload }, function(status)
    busy = false
    if status == 200 then
      for _, p in ipairs(changed) do cache[p._src] = p._key end
    end
  end)
end

local function runActions()
  post("actions", {}, function(status, data)
    if status ~= 200 or not data or not data.actions or #data.actions == 0 then return end
    CreateThread(function() -- consultas ao banco (MySQL ... .await) precisam rodar dentro de uma thread
    local done = {}
    for _, a in ipairs(data.actions) do
      if a.type == "whitelist" and Config.Whitelist.Enabled then
        local ok, err = pcall(Config.Whitelist.Apply, a.game_id, a.discord_id)
        if ok then
          log(("Whitelist liberada para o ID %s"):format(tostring(a.game_id)))
        else
          log(("Falha ao liberar a whitelist do ID %s: %s"):format(tostring(a.game_id), tostring(err)))
        end
      end
      done[#done + 1] = a.id
    end
    post("ack", { ids = done })
    end)
  end)
end

local function heartbeat()
  local online = {}
  for _, s in ipairs(GetPlayers()) do
    local d = discordOf(tonumber(s))
    if d then online[#online + 1] = d end
  end
  post("status", {
    players = #GetPlayers(),
    maxPlayers = GetConvarInt("sv_maxclients", 32),
    hostname = GetConvar("sv_projectName", GetConvar("sv_hostname", "")),
    online = online,
    version = VERSION,
  }, function(status, data)
    if status == 200 and data and data.pending and data.pending > 0 then runActions() end
    if status == 401 then log("^1Chave inválida.^7 Baixe o script de novo no painel (página FiveM).") end
  end)
end

CreateThread(function()
  Wait(5000)
  log(("Conectando ao bot (%s)..."):format(Config.ApiUrl))
  post("status", { players = #GetPlayers(), maxPlayers = GetConvarInt("sv_maxclients", 32), version = VERSION }, function(status, data)
    if status == 200 then log("^2Conectado ao bot!^7") else log(("^1Não conectou (%s): %s^7"):format(tostring(status), data and data.error or "sem resposta")) end
  end)
  local tick = 0
  while true do
    sync()
    if tick % math.max(1, math.floor(30 / Config.SyncInterval)) == 0 then heartbeat() end
    tick = tick + 1
    Wait(Config.SyncInterval * 1000)
  end
end)

AddEventHandler("playerDropped", function()
  cache[source] = nil
  manual[source] = nil
end)

-- Whitelist pelo Discord: só entra quem tem o cargo de aprovado.
if Config.CheckOnConnect then
  AddEventHandler("playerConnecting", function(_, _, deferrals)
    local src = source
    deferrals.defer()
    Wait(0)
    deferrals.update("Verificando sua whitelist no Discord...")
    local answered = false
    post("check", { discord = discordOf(src) }, function(status, data)
      answered = true
      if status == 200 and data and data.allowed == false then
        deferrals.done(data.message or "Você não tem whitelist.")
      elseif status == 200 or Config.AllowIfBotOffline then
        deferrals.done()
      else
        deferrals.done("Não foi possível verificar sua whitelist agora. Tente de novo em instantes.")
      end
    end)
    SetTimeout(8000, function()
      if not answered then
        if Config.AllowIfBotOffline then deferrals.done() else deferrals.done("O sistema de whitelist não respondeu. Tente de novo.") end
      end
    end)
  end)
end

-- Para outros scripts: exports["drn_bridge"]:SetIdentity(source, id, "Nome Sobrenome")
exports("SetIdentity", function(src, id, name)
  manual[src] = { id = tostring(id), name = name }
  cache[src] = nil
  sync()
end)
