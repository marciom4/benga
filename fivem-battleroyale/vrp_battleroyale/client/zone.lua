-- Zona segura ------------------------------------------------------------------
local zone        -- payload do servidor
local zoneEndAt = 0
local zoneRecvAt = 0
local blipZone, blipNext

function ZoneClear()
    zone = nil
    BRC.outsideZone = false
    if blipZone then RemoveBlip(blipZone) blipZone = nil end
    if blipNext then RemoveBlip(blipNext) blipNext = nil end
    SendUI('zone', nil)
end

local function lerp(a, b, t) return a + (b - a) * t end

-- centro/raio atuais calculados localmente
local function currentZone()
    if not zone then return nil end
    if zone.stage == 'shrink' and zone.nextCenter then
        local dur = zone.remaining
        local passed = (GetGameTimer() - zoneRecvAt) / 1000.0
        local t = dur > 0 and math.min(1.0, passed / dur) or 1.0
        return {
            x = lerp(zone.center.x, zone.nextCenter.x, t),
            y = lerp(zone.center.y, zone.nextCenter.y, t),
            r = lerp(zone.radius, zone.nextRadius, t),
        }
    end
    return { x = zone.center.x, y = zone.center.y, r = zone.radius }
end

local function updateBlips()
    local c = currentZone()
    if not c then return end
    if blipZone then RemoveBlip(blipZone) end
    blipZone = AddBlipForRadius(c.x, c.y, 0.0, math.max(1.0, c.r))
    SetBlipColour(blipZone, 3)
    SetBlipAlpha(blipZone, 90)
    if zone.nextCenter then
        if blipNext then RemoveBlip(blipNext) end
        blipNext = AddBlipForRadius(zone.nextCenter.x, zone.nextCenter.y, 0.0, math.max(1.0, zone.nextRadius))
        SetBlipColour(blipNext, 0)
        SetBlipAlpha(blipNext, 60)
    end
end

RegisterNetEvent('br:zone', function(z)
    zone = z
    zoneRecvAt = GetGameTimer()
    zoneEndAt = GetGameTimer() + z.remaining * 1000
    updateBlips()
end)

-- desenho dos cilindros
CreateThread(function()
    while true do
        if zone and BRC.inMatch then
            local c = currentZone()
            local col = Config.ZoneColor
            DrawMarker(1, c.x, c.y, -150.0, 0, 0, 0, 0, 0, 0, c.r * 2.0, c.r * 2.0, 1200.0,
                col.r, col.g, col.b, col.a, false, false, 2, false, nil, nil, false)
            if zone.nextCenter and zone.stage == 'wait' then
                local n = Config.NextZoneColor
                DrawMarker(1, zone.nextCenter.x, zone.nextCenter.y, -150.0, 0, 0, 0, 0, 0, 0,
                    zone.nextRadius * 2.0, zone.nextRadius * 2.0, 1200.0, n.r, n.g, n.b, n.a, false, false, 2, false, nil, nil, false)
            end
            Wait(0)
        else
            Wait(500)
        end
    end
end)

-- dano fora da zona + HUD
CreateThread(function()
    local tick = 0
    while true do
        Wait(250)
        if zone and BRC.inMatch then
            local c = currentZone()
            local ped = PlayerPedId()
            local p = GetEntityCoords(ped)
            local dist = math.sqrt((p.x - c.x) ^ 2 + (p.y - c.y) ^ 2)
            BRC.outsideZone = dist > c.r

            tick = tick + 1
            if tick % 4 == 0 then
                -- atualiza blip do círculo atual a cada 1s durante o fechamento
                if zone.stage == 'shrink' then updateBlips() end
                if BRC.alive and not BRC.inPlane and BRC.outsideZone and not IsEntityDead(ped) then
                    local hp = GetEntityHealth(ped)
                    SetEntityHealth(ped, math.max(0, hp - (zone.damage or 1)))
                    ShakeGameplayCam('SMALL_EXPLOSION_SHAKE', 0.05)
                end
            end

            SendUI('zone', {
                phase = zone.phase, total = zone.total, stage = zone.stage,
                remaining = math.max(0, (zoneEndAt - GetGameTimer()) / 1000),
                outside = BRC.outsideZone,
                distance = BRC.outsideZone and math.floor(dist - c.r) or 0,
            })
        end
    end
end)

-- efeito visual fora da zona
CreateThread(function()
    local fx = false
    while true do
        Wait(500)
        local want = BRC.inMatch and BRC.alive and BRC.outsideZone
        if want and not fx then
            SetTimecycleModifier('BlackOut') SetTimecycleModifierStrength(0.25) fx = true
        elseif not want and fx then
            ClearTimecycleModifier() fx = false
        end
    end
end)
