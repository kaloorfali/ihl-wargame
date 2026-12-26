# Licences and third-party material

| What | Licence |
|---|---|
| The source code in this repository | [Apache License 2.0](LICENSE) |
| Learning content: `content/` and the texts on the Learn and About pages | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

## Included in the repository

| Material | Where | Source and licence |
|---|---|---|
| Maritime zones (simplified) | `public/maritime/` | Flanders Marine Institute (VLIZ), Maritime Boundaries Geodatabase, [marineregions.org](https://www.marineregions.org/), CC BY 4.0. Regenerate with `npm run data:maritime`. |
| Symbol names and codes in the guided symbol builder | `services/guidedMilsymbolCatalog.ts` | From the symbol standard packages [milstandard-e](https://github.com/spatialillusions/milstandard-e), [mil-std-2525](https://github.com/spatialillusions/mil-std-2525) and [stanag-app6](https://github.com/spatialillusions/stanag-app6) by Måns Beckman, Spatial Illusions, MIT (text below). |
| Country flags for military symbols | `services/countryFlagSymbols.json` | [flag-icons](https://github.com/lipis/flag-icons) by Panayiotis Lipiridis, MIT (text below). Regenerate with `npm run data:flags`. |
| App icon (shield) | `public/favicon*`, `public/apple-touch-icon.png` | [Lucide](https://lucide.dev/license), ISC, Copyright (c) Lucide Contributors. |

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

## MIT licence

This licence applies to the material marked MIT under "Included in the repository":

- Copyright (c) 2013 Panayiotis Lipiridis (flag-icons)
- Copyright (c) 2017 Måns Beckman - www.spatialillusions.com (symbol standard packages)

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
