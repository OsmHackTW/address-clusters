import { Protocol } from 'https://cdn.jsdelivr.net/npm/pmtiles@4.5.0/+esm';

const { maplibregl } = window;

// The tiles sit next to the page; ?pmtiles=<url> points the demo at another file.
const tilesUrl = new URL(
  new URLSearchParams(location.search).get('pmtiles') ?? 'cluster.pmtiles',
  location.href,
).href;

// OpenFreeMap only serves Noto Sans glyphs. CJK characters are drawn with
// system fonts through localIdeographFontFamily, so the glyph server
// only needs to cover Latin letters and digits.
const LABEL_FONT = ['Noto Sans Regular'];

// Reuse the cluster layers of the Tileserver GL style (a symlink to
// tileserver/styles/address-clusters.json), pointing its source at the tiles
// and swapping its font.
const overlayPromise = fetch('address-clusters.json').then((r) => r.json());

const protocol = new Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile);

const map = new maplibregl.Map({
  container: 'map',
  style: 'https://tiles.openfreemap.org/styles/liberty',
  center: [121.543, 25.026],
  zoom: 15,
  hash: true,
  localIdeographFontFamily:
    '"Noto Sans TC", "Noto Sans CJK TC", "PingFang TC", "Microsoft JhengHei", sans-serif',
});
map.addControl(new maplibregl.NavigationControl(), 'top-right');
map.addControl(new maplibregl.GeolocateControl(), 'top-right');
map.addControl(new maplibregl.ScaleControl(), 'bottom-left');

map.on('load', async () => {
  const overlay = await overlayPromise;
  map.addSource('cluster', { ...overlay.sources.cluster, url: `pmtiles://${tilesUrl}` });
  for (const layer of overlay.layers) {
    if (layer.layout?.['text-font']) {
      layer.layout['text-font'] = LABEL_FONT;
    }
    map.addLayer({ ...layer, source: 'cluster' });
  }
});

const clickable = ['cluster-fill', 'cluster-point'];

map.on('click', clickable, (e) => {
  const { city, district, label, cnt, addrs } = e.features[0].properties;
  const body = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = label;
  const place = document.createElement('div');
  place.textContent = `${city}${district}`;
  const stats = document.createElement('dl');
  for (const [term, value] of [['Positions', cnt], ['Addresses', addrs]]) {
    const dt = document.createElement('dt');
    dt.textContent = term;
    const dd = document.createElement('dd');
    dd.textContent = Number(value).toLocaleString();
    stats.append(dt, dd);
  }
  body.append(title, place, stats);
  new maplibregl.Popup().setLngLat(e.lngLat).setDOMContent(body).addTo(map);
});

for (const id of clickable) {
  map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
}
