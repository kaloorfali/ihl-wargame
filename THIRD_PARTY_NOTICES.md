# Licences and third-party material

| What | Licence |
|---|---|
| The source code in this repository | [Apache License 2.0](LICENSE) |
| Learning content: `content/`, the built-in exercises (battle drills) and the texts on the Learn and About pages | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

## Included in the repository

| Material | Where | Source and licence |
|---|---|---|
| Maritime zones (simplified) | `public/maritime/` | Flanders Marine Institute (VLIZ), Maritime Boundaries Geodatabase, [marineregions.org](https://www.marineregions.org/), CC BY 4.0. Regenerate with `npm run data:maritime`. |
| Symbol names and codes in the guided symbol builder | `services/guidedMilsymbolCatalog.ts` | Derived from the unit generator by [Spatial Illusions](https://www.spatialillusions.com/), whose symbol standard packages are MIT licensed. |

Runtime libraries are installed from npm under their own licences. Military symbols are drawn with [milsymbol](https://github.com/spatialillusions/milsymbol) (MIT).

## Online services used by default

The app loads maps and place data from public services. They are run by others, have their own terms and may limit heavy use. If you host this app for many people, read the terms and consider your own tile source; the addresses are in `constants.ts` and `config/map.config.ts`.

| Service | Used for | Terms |
|---|---|---|
| OpenStreetMap | Standard map, place search (Nominatim) and protected sites (Overpass) | [Tile policy](https://operations.osmfoundation.org/policies/tiles/), data under ODbL |
| Esri | Satellite, terrain and grey maps | [Esri terms](https://www.esri.com/en-us/legal/terms/full-master-agreement) |
| OpenTopoMap | Topographic map | CC-BY-SA |
| OpenFreeMap | Dark, light and other vector maps, 3D buildings | [openfreemap.org](https://openfreemap.org/) |
| Mapterhorn, AWS Terrain Tiles | Elevation | [Mapterhorn](https://mapterhorn.com/attribution), [AWS](https://registry.opendata.aws/terrain-tiles/) |
| Overpass at private.coffee | Protected sites, when the main Overpass server does not answer | [overpass.private.coffee](https://overpass.private.coffee/), data under ODbL |
| OSRM | Road routes | [Demo server policy](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server) |

The credits these services require are shown in the corner of the map. Keep them there.
