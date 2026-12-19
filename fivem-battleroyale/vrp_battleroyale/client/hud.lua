-- Alimenta o HUD (vida, colete, arma) e esconde partes do HUD nativo ----------
CreateThread(function()
    while true do
        if BRC.inMatch then
            local ped = PlayerPedId()
            local hp = math.max(0, GetEntityHealth(ped) - 100)
            local _, weapon = GetCurrentPedWeapon(ped, true)
            local ammoClip, ammoTotal = 0, 0
            if weapon and weapon ~= GetHashKey('WEAPON_UNARMED') then
                local _, clip = GetAmmoInClip(ped, weapon)
                ammoClip = clip or 0
                ammoTotal = math.max(0, GetAmmoInPedWeapon(ped, weapon) - ammoClip)
            end
            SendUI('status', {
                health = hp, armor = GetPedArmour(ped),
                clip = ammoClip, ammo = ammoTotal,
                armed = weapon ~= GetHashKey('WEAPON_UNARMED'),
                heading = math.floor((360.0 - GetGameplayCamRot(2).z) % 360.0),
            })
            Wait(150)
        else
            Wait(1000)
        end
    end
end)

CreateThread(function()
    while true do
        if BRC.inMatch then
            HideHudComponentThisFrame(2)  -- ícone da arma
            HideHudComponentThisFrame(3)  -- dinheiro
            HideHudComponentThisFrame(4)
            HideHudComponentThisFrame(7)  -- nome da área
            HideHudComponentThisFrame(9)  -- nome da rua
            HideHudComponentThisFrame(13)
            Wait(0)
        else
            Wait(1000)
        end
    end
end)
