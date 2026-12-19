-- Avião de salto + paraquedas -----------------------------------------------
local plane, cam
local planeData
local planeStart = 0
local jumped = false

local function loadModel(m)
    local hash = type(m) == 'number' and m or GetHashKey(m)
    RequestModel(hash)
    local t = 0
    while not HasModelLoaded(hash) and t < 200 do Wait(25) t = t + 1 end
    return hash
end

function StopPlane()
    BRC.inPlane = false
    if cam then
        RenderScriptCams(false, true, 800, true, false)
        DestroyCam(cam, false)
        cam = nil
    end
    if plane and DoesEntityExist(plane) then DeleteEntity(plane) end
    plane = nil
    SendUI('plane', nil)
end

local function planePos(progress)
    local f, t = planeData.from, planeData.to
    return vector3(f.x + (t.x - f.x) * progress, f.y + (t.y - f.y) * progress, f.z)
end

local function doJump()
    if jumped then return end
    jumped = true
    local ped = PlayerPedId()
    local pos = GetEntityCoords(plane or ped)
    DetachEntity(ped, true, false)
    StopPlane()
    SetEntityVisible(ped, true, false)
    SetEntityCollision(ped, true, true)
    FreezeEntityPosition(ped, false)
    SetEntityInvincible(ped, false)
    GiveWeaponToPed(ped, GetHashKey('GADGET_PARACHUTE'), 1, false, false)
    SetPedParachuteTintIndex(ped, math.random(0, 13))
    SetEntityCoords(ped, pos.x, pos.y, pos.z - 12.0, false, false, false, false)
    SetEntityVelocity(ped, 0.0, 0.0, -10.0)
    TriggerServerEvent('br:landed')
    SendUI('dropping', true)
    PlaySoundFrontend(-1, 'Jump', 'DLC_HEIST_HACKING_SNAKE_SOUNDS', true)

    -- abre o paraquedas automaticamente se o jogador esquecer
    CreateThread(function()
        local ped2 = PlayerPedId()
        while BRC.inMatch and BRC.alive do
            local c = GetEntityCoords(ped2)
            local height = GetEntityHeightAboveGround(ped2)
            local state = GetPedParachuteState(ped2)
            if state == 0 and height < 180.0 then ForcePedToOpenParachute(ped2) end
            if not IsEntityInAir(ped2) and state ~= 0 and state ~= 1 and state ~= 2 then break end
            Wait(100)
        end
        SendUI('dropping', false)
    end)
end

function StartPlane(data)
    planeData = data
    jumped = false
    BRC.inPlane = true
    DoScreenFadeOut(400)
    Wait(450)

    local hash = loadModel(Config.Plane.model)
    local start = planePos(0.0)
    local heading = GetHeadingFromVector_2d(data.to.x - data.from.x, data.to.y - data.from.y)
    plane = CreateVehicle(hash, start.x, start.y, start.z, heading, false, false)
    SetEntityInvincible(plane, true)
    SetVehicleEngineOn(plane, true, true, false)
    ControlLandingGear(plane, 3)
    SetEntityCollision(plane, false, false)
    FreezeEntityPosition(plane, true)
    SetModelAsNoLongerNeeded(hash)

    local ped = PlayerPedId()
    RemoveAllPedWeapons(ped, true)
    SetEntityInvincible(ped, true)
    SetEntityVisible(ped, false, false)
    SetEntityCollision(ped, false, false)
    AttachEntityToEntity(ped, plane, 0, 0.0, 0.0, -3.0, 0.0, 0.0, 0.0, false, false, false, false, 2, true)

    cam = CreateCam('DEFAULT_SCRIPTED_CAMERA', true)
    SetCamFov(cam, 60.0)
    RenderScriptCams(true, false, 0, true, false)
    DoScreenFadeIn(800)

    local total = #(data.to - data.from)
    planeStart = GetGameTimer()
    local orbitH, orbitP = 180.0, -15.0

    SendUI('plane', { key = Config.Keys.pickup })

    CreateThread(function()
        while BRC.inPlane and plane do
            local elapsed = (GetGameTimer() - planeStart) / 1000.0
            local progress = math.min(1.0, (elapsed * data.speed) / total)
            local p = planePos(progress)
            SetEntityCoordsNoOffset(plane, p.x, p.y, p.z, false, false, false)
            SetEntityHeading(plane, heading)

            -- câmera orbital com o mouse
            DisableAllControlActions(0)
            EnableControlAction(0, 1, true)
            EnableControlAction(0, 2, true)
            EnableControlAction(0, 245, true) -- chat
            orbitH = orbitH - GetDisabledControlNormal(0, 1) * 6.0
            orbitP = math.max(-60.0, math.min(10.0, orbitP - GetDisabledControlNormal(0, 2) * 4.0))
            local rh, rp = math.rad(heading + orbitH), math.rad(orbitP)
            local dist = 45.0
            local cx = p.x + math.sin(-rh) * math.cos(rp) * dist
            local cy = p.y + math.cos(-rh) * math.cos(rp) * dist
            local cz = p.z - math.sin(rp) * dist + 6.0
            SetCamCoord(cam, cx, cy, cz)
            PointCamAtCoord(cam, p.x, p.y, p.z)

            SendUI('planeProgress', progress)

            if IsDisabledControlJustPressed(0, 38) or IsControlJustPressed(0, 38) then -- E
                doJump()
                break
            end
            if progress >= Config.Plane.autoJumpPct then
                doJump()
                break
            end
            Wait(0)
        end
    end)
end
