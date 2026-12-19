BR = BR or {}

function BR.WeightedPick(list)
    local total = 0.0
    for _, v in ipairs(list) do total = total + (v.weight or 1) end
    local roll = math.random() * total
    for _, v in ipairs(list) do
        roll = roll - (v.weight or 1)
        if roll <= 0 then return v end
    end
    return list[#list]
end

function BR.Dist2D(a, b)
    local dx, dy = a.x - b.x, a.y - b.y
    return math.sqrt(dx * dx + dy * dy)
end

function BR.FormatTime(s)
    s = math.max(0, math.floor(s))
    return string.format('%02d:%02d', s // 60, s % 60)
end

function BR.ItemLabel(id)
    local it = Config.Items[id]
    return it and it.label or id
end

function BR.RarityColor(r)
    local rr = Config.Rarities[r or 'comum']
    return rr and rr.color or '#ffffff'
end
