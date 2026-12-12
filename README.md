# Address Cluster Map of Taiwan

This project generates an address cluster map from the addresses imported into OpenStreetMap
from local government open data, serving as a utility for mappers to check and map
road and alley names in Taiwan.

![Address clusters around Da'an, Taipei, over OpenStreetMap](screenshot.jpg)

Try the [web demo](https://osmhacktw.github.io/address-clusters/) in your browser.

## How to use

### Serve raster tiles

Docker is required. Start the tile server with the latest data:

```sh
docker run --rm -p 127.0.0.1:8886:8080 ghcr.io/osmhacktw/address-clusters
```

It renders raster tiles on demand at `http://localhost:8886/`.
To use it in JOSM, add a TMS imagery layer with this URL:

```text
tms[11,19]:http://localhost:8886/styles/address-clusters/{zoom}/{x}/{y}.png
```

Tileserver GL renders 256px tiles with the map one zoom level lower,
so z11 is the lowest zoom with content.

The image is tagged with the date of the OSM extract, e.g. `ghcr.io/osmhacktw/address-clusters:2026-11-11`.
The PMTiles files are also available from [Releases](https://github.com/OsmHackTW/address-clusters/releases).
To serve your own `cluster.pmtiles`, mount its directory at `/source`:

```sh
docker run --rm -p 127.0.0.1:8886:8080 -v ./source:/source:ro ghcr.io/osmhacktw/address-clusters
```

When changing the style, build the image locally with `docker build -t address-clusters tileserver/`
and run `address-clusters` in place of the image above.

### Web demo

[web/](web/) is a static page that shows the clusters over an [OpenFreeMap](https://openfreemap.org/) base map
with [MapLibre GL JS](https://maplibre.org/) and [PMTiles](https://docs.protomaps.com/pmtiles/),
loaded from CDNs without a build step.
It reuses the layers in [tileserver/styles/address-clusters.json](tileserver/styles/address-clusters.json),
switching the label font to the base map's Noto Sans;
Chinese characters are drawn with system fonts through MapLibre's `localIdeographFontFamily`.
Click a cluster to see its address counts.

`web/address-clusters.json` and `web/cluster.pmtiles` are symlinks to the style and to `source/cluster.pmtiles`.
To try it locally, generate `source/cluster.pmtiles` or download it from the latest release
with `gh release download --pattern cluster.pmtiles --dir source`,
then serve `web/` with a server that supports HTTP range requests
(Python's `http.server` does not), for example:

```sh
npx http-server web -p 8087 -c-1
```

Then open `http://localhost:8087/`.
Add `?pmtiles=<url>` to load another PMTiles file.

### Generate PMTiles from an OSM extract

Docker (with Docker Compose) is required.

First, get the Taiwan extract from [Geofabrik Download Server](https://download.geofabrik.de/asia/taiwan.html)
and put it in `source/`.
The download is named `taiwan-YYMMDD.osm.pbf`, so set `PBF` to its filename
(the default is `taiwan-latest.osm.pbf`), then run the `importer` to import addresses into PostgreSQL
and build the clusters, and the `converter` to use GDAL to generate `source/cluster.pmtiles`:

```sh
export PBF=taiwan-261211.osm.pbf
docker compose run --rm importer
docker compose run --rm converter
```

As of December 2026 (`taiwan-261211.osm.pbf`), the `importer` took about 205 seconds and the `converter` took about 125 seconds
on my Ryzen 5 5600G machine running WSL 2.
The `addresses` table will have 10,040,731 entries on 5,451,464 distinct positions, generating 247,462 address clusters;
the generated PMTiles file is 48 MB.

### Releases

The [Build tiles](.github/workflows/build-tiles.yml) workflow is run manually,
from the Actions tab or with `gh workflow run build-tiles.yml`.
It downloads the latest Taiwan extract from Geofabrik, generates the PMTiles,
publishes them as a release tagged with the extract date,
and builds the tile server image with the PMTiles bundled
([tileserver-image.yml](.github/workflows/tileserver-image.yml)).
The image workflow can also be run alone to rebuild the image for an existing release,
e.g. after changing the style.

The same run deploys the [web demo](#web-demo) with the new PMTiles to GitHub Pages
([pages.yml](.github/workflows/pages.yml)); the PMTiles file is not committed.
The Pages workflow can also be run alone, with the latest or a given release,
e.g. after changing the page or to roll back the data.
Pages must be set to deploy from GitHub Actions in the repository settings.

## Design

### Architecture

The pipeline is a set of Docker Compose services sharing the `source/` directory,
and the tile server is a separate image:

```text
OSM extract (.pbf) ──importer──▶ PostGIS ──converter──▶ cluster.pmtiles ──tileserver──▶ raster tiles (JOSM)
```

* `postgis`: PostgreSQL with PostGIS, holding the imported addresses and the clusters.
  It is started automatically by the `importer` and `converter`.
* `importer`: [osm2pgsql](https://osm2pgsql.org/) loads address nodes into the `addresses` table
  with a flex style ([importer/addresses.lua](importer/addresses.lua)).
  Only nodes with `addr:city` and a source tag (`addr:TW:dataset` or `source:url`) are kept,
  which selects the open data imports.
  Nodes with `source=桃園市政府` are kept too, for an independent import in Bade, Taoyuan
  that has neither tag.
  Then [importer/cluster.sql](importer/cluster.sql) builds the `address_clusters` materialized view.
* `converter`: GDAL's `ogr2ogr` exports `address_clusters` as vector tiles (z10–z15)
  into `source/cluster.pmtiles`.
* [tileserver/](tileserver/): [Tileserver GL](https://github.com/maptiler/tileserver-gl) renders the PMTiles
  into raster tiles with the style in [tileserver/styles/](tileserver/styles/),
  for editors that cannot display vector tiles.
  Traditional Chinese glyphs are built from Noto Sans CJK TC when building the image.

The [web demo](#web-demo) reads the same PMTiles directly in the browser.

### How clusters are made

* Addresses are grouped by city, district and `addr:street` (or `addr:place` when there is no street).
  Spelling variants like 台/臺 are folded together.
* Floors and units on the same position are counted once.
* Positions within 200m are clustered with DBSCAN. A lone position is kept as a point,
  unless the same address also exists elsewhere, which makes it a likely stray.
* Clusters longer than 1.5km are split into ~1km pieces with k-means,
  and drawn as concave hulls.

## License

The code is under the [MIT License](LICENSE).
The generated PMTiles and the tile server images contain data derived from OpenStreetMap,
© OpenStreetMap contributors, available under the [Open Database License](https://www.openstreetmap.org/copyright).
