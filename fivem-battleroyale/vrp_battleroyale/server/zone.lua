Zone = {
    active = false,
    phase = 0,
    center = nil, radius = 0.0,
    nextCenter = nil, nextRadius = 0.0,
    stage = 'wait',      -- wait | shrink | final
    stageStart = 0, stageEnd = 0,
    fromCenter = nil, fromRadius = 0.0,
    token = 0,
}

local function now() return GetGameTimer() / 1000.0 end

local function pickNext(center, radius, newRadius)
    local a = math.random() * math.pi * 2
    local maxOff = math.max(0.0, radius - newRadius)
    local r = math.sqrt(math.random()) * maxOff
    return vector3(center.x + math.cos(a) * r, center.y + math.sin(a) * r, center.z)
end

-- posição/raio atuais (interpolado durante o fechamento)
function Zone.Current()
    if not Zone.center then return { center = Config.Map.center, radius = Config.Map.radius } end
    if Zone.stage == 'shrink' then
        local t = math.min(1.0, math.max(0.0, (now() - Zone.stageStart) / (Zone.stageEnd - Zone.stageStart)))
        local c = Zone.fromCenter + (Zone.nextCenter - Zone.fromCenter) * t
        local r = Zone.fromRadius + (Zone.nextRadius - Zone.fromRadius) * t
        return { center = c, radius = r }
    end
    return { center = Zone.center, radius = Zone.radius }
end

function Zone.Payload()
    local cur = Zone.Current()
    local ph = Config.ZonePhases[Zone.phase] or Config.ZonePhases[#Config.ZonePhases]
    return {
        phase = Zone.phase, total = #Config.ZonePhases, stage = Zone.stage,
        center = { x = cur.center.x, y = cur.center.y },
        radius = cur.radius,
        nextCenter = Zone.nextCenter and { x = Zone.nextCenter.x, y = Zone.nextCenter.y } or nil,
        nextRadius = Zone.nextRadius,
        remaining = math.max(0, Zone.stageEnd - now()),
        damage = ph and ph.damage or 1,
    }
end

function Zone.Broadcast()
    MatchBroadcast('br:zone', Zone.Payload())
end

local function beginPhase(i)
    local ph = Config.ZonePhases[i]
    if not ph then
        Zone.stage = 'final'
        Zone.stageEnd = now()
        Zone.Broadcast()
        return
    end
    Zone.phase = i
    Zone.stage = 'wait'
    Zone.nextRadius = ph.radius
    Zone.nextCenter = pickNext(Zone.center, Zone.radius, ph.radius)
    Zone.stageStart = now()
    Zone.stageEnd = now() + ph.wait
    Zone.Broadcast()
    MatchBroadcast('br:notify', ('Fase %d: a zona vai fechar em %s'):format(i, BR.FormatTime(ph.wait)), 'warning')
end

local function beginShrink()
    local ph = Config.ZonePhases[Zone.phase]
    Zone.stage = 'shrink'
    Zone.fromCenter, Zone.fromRadius = Zone.center, Zone.radius
    Zone.stageStart = now()
    Zone.stageEnd = now() + ph.shrink
    Zone.Broadcast()
    MatchBroadcast('br:notify', 'A ZONA ESTÁ FECHANDO!', 'error')
end

function Zone.Start()
    Zone.token = Zone.token + 1
    local token = Zone.token
    Zone.active = true
    Zone.center = Config.Map.center
    Zone.radius = Config.Map.radius
    beginPhase(1)

    CreateThread(function()
        while Zone.active and Zone.token == token do
            if Zone.stage == 'wait' and now() >= Zone.stageEnd then
                beginShrink()
            elseif Zone.stage == 'shrink' and now() >= Zone.stageEnd then
                Zone.center, Zone.radius = Zone.nextCenter, Zone.nextRadius
                beginPhase(Zone.phase + 1)
            end
            Wait(250)
        end
    end)

    -- reenvia o estado a cada 5s para corrigir desvios de relógio
    CreateThread(function()
        while Zone.active and Zone.token == token do
            Wait(5000)
            if Zone.active and Zone.token == token then Zone.Broadcast() end
        end
    end)
end

function Zone.Skip()
    if not Zone.active then return end
    if Zone.stage == 'wait' then
        Zone.stageEnd = now()
    elseif Zone.stage == 'shrink' then
        Zone.stageEnd = now()
    end
end

function Zone.Stop()
    Zone.active = false
    Zone.token = Zone.token + 1
    Zone.center = nil
end
