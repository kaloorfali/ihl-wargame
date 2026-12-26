#!/usr/bin/env node
/**
 * Builds services/countryFlagSymbols.json, the flags for military symbols, from flag-icons.
 *
 * Flags: flag-icons by Panayiotis Lipiridis, MIT licence, https://github.com/lipis/flag-icons.
 * The licence text is in THIRD_PARTY_NOTICES.md.
 *
 * Usage:
 *   npm run data:flags
 *
 * The npm command installs flag-icons and svgo for the occasion, without adding
 * them to package.json. The output is committed.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { optimize } from 'svgo';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FLAGS = path.join(ROOT, 'node_modules', 'flag-icons', 'flags', '4x3');
const OUT = path.join(ROOT, 'services', 'countryFlagSymbols.json');

/** Country codes with three letters, as in the symbol options, and the file in flag-icons. */
const CODES = `
AFG af AGO ao ALB al ARE ae ARG ar ARM am ATG ag AUS au AUT at AZE az BDI bi BEL be BEN bj BFA bf BGD bd
BGR bg BHR bh BHS bs BIH ba BLM bl BLR by BLZ bz BOL bo BRA br BRB bb BRN bn BTN bt BWA bw CAF cf CAN ca
CHE ch CHL cl CHN cn CIV ci CMR cm COD cd COG cg COL co COM km CPV cv CRI cr CUB cu CUW cw CYP cy CZE cz
DEU de DJI dj DNK dk DOM do DZA dz ECU ec EGY eg ERI er ESP es EST ee ETH et FIN fi FJI fj FRA fr GAB ga
GBR gb GEO ge GHA gh GIN gn GMB gm GNB gw GNQ gq GRC gr GTM gt GUY gy HND hn HRV hr HTI ht HUN hu IDN id
IND in IRL ie IRN ir IRQ iq ISL is ISR il ITA it JAM jm JOR jo JPN jp KAZ kz KEN ke KGZ kg KHM kh KNA kn
KOR kr KWT kw LAO la LBN lb LBR lr LBY ly LKA lk LSO ls LTU lt LUX lu LVA lv MAC mo MAR ma MCO mc MDA md
MDG mg MDV mv MEX mx MKD mk MLI ml MLT mt MMR mm MNE me MNG mn MOZ mz MRT mr MUS mu MWI mw MYS my NAM na
NATO nato NER ne NGA ng NIC ni NLD nl NOR no NPL np NZL nz OMN om PAK pk PAN pa PER pe PHL ph PNG pg POL pl
PRK kp PRT pt PRY py PSE ps QAT qa ROU ro RUS ru RWA rw SAU sa SDN sd SEN sn SGP sg SLE sl SLV sv SMR sm
SOM so SRB rs SSD ss STP st SUR sr SVK sk SVN si SWE se SWZ sz SYC sc SYR sy TCD td TGO tg THA th TJK tj
TKM tm TLS tl TON to TTO tt TUN tn TUR tr TWN tw TZA tz UGA ug UKR ua UN un URY uy USA us UZB uz VEN ve
VNM vn VUT vu XKX xk YEM ye ZAF za ZMB zm ZWE zw
`.trim().split(/\s+/);

const library = {};
for (let index = 0; index < CODES.length; index += 2) {
    const [code, file] = [CODES[index], CODES[index + 1]];
    const source = await readFile(path.join(FLAGS, `${file}.svg`), 'utf8');
    if (!source.includes('viewBox="0 0 640 480"')) throw new Error(`${file}.svg has another size`);
    const { data } = optimize(source, {
        multipass: true,
        floatPrecision: 1,
        plugins: [
            { name: 'preset-default', params: { overrides: { convertTransform: { floatPrecision: 4 } } } },
            { name: 'prefixIds', params: { prefix: `flag-${file}`, delim: '-' } },
            'removeXlink',
        ],
    });
    // The drawing without its <svg> element. Attributes that apply to all of it move to a group.
    const [, attributes, drawing] = data.match(/^<svg([^>]*)>(.*)<\/svg>$/s);
    const shared = attributes.replace(/\s(xmlns(:\w+)?|viewBox|id|width|height)="[^"]*"/g, '');
    library[code] = [{ type: 'svg', svg: shared ? `<g${shared}>${drawing}</g>` : drawing }];
}

await writeFile(OUT, `${JSON.stringify(library, null, 0)}\n`);
console.log(`${Object.keys(library).length} flags written to ${path.relative(ROOT, OUT)}`);
