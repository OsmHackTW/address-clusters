local addresses = osm2pgsql.define_node_table('addresses', {
    { column = 'city' },
    { column = 'district' },
    { column = 'street' },
    { column = 'place' },
    { column = 'housenumber' },
    { column = 'geom',       type = 'point', not_null = true },
}
)

function osm2pgsql.process_node(object)
    local t = object.tags
    -- Open data imports carry a dataset ID or URL, except for an independent
    -- import in Bade, Taoyuan that is marked only by its source.
    if not (t['addr:city'] and
            (t['addr:TW:dataset'] or t['source:url'] or
             t['source'] == '桃園市政府')) then
        return
    end
    local a = {
        city = object.tags['addr:city'],
        district = object.tags['addr:district'],
        street = object.tags['addr:street'],
        place = object.tags['addr:place'],
        housenumber = object.tags['addr:housenumber'],
        geom = object:as_point()
    }
    addresses:insert(a)
end
