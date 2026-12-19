-- Painel admin (cliente) -----------------------------------------------------
RegisterNetEvent('br:openAdmin', function()
    SendUI('openAdmin', {})
    UIFocus('admin')
    TriggerServerEvent('br:adminData')
end)

RegisterNetEvent('br:adminData', function(d) SendUI('adminData', d) end)

RegisterNUICallback('adminAction', function(d, cb)
    if d.action == 'copyCoords' then
        local ped = PlayerPedId()
        local c = GetEntityCoords(ped)
        local txt = ('vector4(%.2f, %.2f, %.2f, %.1f)'):format(c.x, c.y, c.z, GetEntityHeading(ped))
        print('[BR] ' .. txt)
        cb({ coords = txt })
        return
    end
    TriggerServerEvent('br:adminAction', d.action, d.data or {})
    cb('ok')
end)

RegisterNUICallback('adminRefresh', function(_, cb)
    TriggerServerEvent('br:adminData')
    cb('ok')
end)
