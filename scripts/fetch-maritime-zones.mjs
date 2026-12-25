#!/usr/bin/env node
/**
 * Downloads maritime zone layers from the Marine Regions WFS (VLIZ) and
 * simplifies them into lightweight GeoJSON files under public/maritime/.
 *
 * Data: Flanders Marine Institute (VLIZ), Maritime Boundaries Geodatabase.
 * License: CC-BY 4.0 — attribution "Marine Regions / VLIZ" is required and
 * is rendered in the map attribution control.
 *
 * Usage:
 *   npm run data:maritime                 # all layers
 *   npm run data:maritime -- eez_12nm     # single layer
 *
 * It needs mapshaper, which is large and used for nothing else. The npm command
 * installs it for the occasion, without adding it to package.json.
 *
 * Re-run only when Marine Regions publishes a new version; outputs are
 * committed so builds never depend on the VLIZ server.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mapshaper from 'mapshaper';

const WFS_BASE = 'https://geo.vliz.be/geoserver/MarineRegions/wfs';
const PAGE_SIZE = 100;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'maritime');

/** @type {Array<{key: string, typeName: string, simplifyPct: number, fields: string[]}>} */
const LAYERS = [
    { key: 'eez', typeName: 'eez', simplifyPct: 4, fields: ['mrgid', 'geoname', 'pol_type', 'territory1', 'sovereign1'] },
    { key: 'eez_boundaries', typeName: 'eez_boundaries', sortField: 'line_id', simplifyPct: 5, fields: ['line_name', 'line_type', 'territory1', 'territory2', 'sovereign1', 'sovereign2'] },
    { key: 'territorial_seas', typeName: 'eez_12nm', simplifyPct: 4, fields: ['mrgid', 'geoname', 'pol_type', 'territory1', 'sovereign1'] },
    { key: 'contiguous_zones', typeName: 'eez_24nm', simplifyPct: 4, fields: ['mrgid', 'geoname', 'pol_type', 'territory1', 'sovereign1'] },
    { key: 'internal_waters', typeName: 'eez_internal_waters', simplifyPct: 3, fields: ['mrgid', 'geoname', 'pol_type', 'territory1', 'sovereign1'] },
    { key: 'archipelagic_waters', typeName: 'eez_archipelagic_waters', simplifyPct: 5, fields: ['mrgid', 'geoname', 'pol_type', 'territory1', 'sovereign1'] },
    { key: 'high_seas', typeName: 'high_seas', simplifyPct: 4, fields: ['mrgid', 'name'] },
    { key: 'ecs', typeName: 'ecs', simplifyPct: 5, fields: ['mrgid', 'geoname', 'pol_type', 'territory1', 'sovereign1'] },
    { key: 'ecs_boundaries', typeName: 'ecs_boundaries', sortField: 'line_id', simplifyPct: 8, fields: ['line_name', 'line_type', 'sovereign1', 'sovereign2'] },
];

const wfsUrl = (typeName, sortField, startIndex) => `${WFS_BASE}?service=WFS&version=2.0.0&request=GetFeature`
    + `&typeNames=MarineRegions:${typeName}&outputFormat=application/json&srsName=EPSG:4326`
    + `&count=${PAGE_SIZE}&startIndex=${startIndex}&sortBy=${sortField}`;

async function fetchPage(typeName, sortField, startIndex, attempt = 1) {
    try {
        const res = await fetch(wfsUrl(typeName, sortField, startIndex));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
    } catch (err) {
        if (attempt >= 4) throw err;
        const backoffMs = attempt * 15000;
        console.warn(`  page ${startIndex} failed (${err.message}), retry ${attempt}/3 in ${backoffMs / 1000}s`);
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        return fetchPage(typeName, sortField, startIndex, attempt + 1);
    }
}

async function downloadLayer(typeName, sortField) {
    const features = [];
    for (let startIndex = 0; ; startIndex += PAGE_SIZE) {
        const page = await fetchPage(typeName, sortField, startIndex);
        features.push(...page.features);
        const total = page.numberMatched ?? page.totalFeatures;
        console.log(`  ${features.length}/${total} features`);
        if (page.features.length < PAGE_SIZE || features.length >= total) break;
    }
    return { type: 'FeatureCollection', features };
}

async function processLayer(layer) {
    console.log(`\n=== ${layer.key} (MarineRegions:${layer.typeName})`);
    const rawPath = path.join(tmpdir(), `marineregions_${layer.key}.json`);
    if (await readFile(rawPath).then(() => true, () => false)) {
        console.log('  using cached download');
    } else {
        const raw = await downloadLayer(layer.typeName, layer.sortField ?? 'mrgid');
        await writeFile(rawPath, JSON.stringify(raw));
        raw.features.length = 0;
    }

    const outPath = path.join(OUT_DIR, `${layer.key}.geojson`);
    const cmd = [
        `-i "${rawPath}"`,
        `-simplify weighted keep-shapes ${layer.simplifyPct}%`,
        '-clean allow-empty',
        `-filter-fields ${layer.fields.join(',')}`,
        `-o "${outPath}" format=geojson precision=0.0001`,
    ].join(' ');
    await mapshaper.runCommands(cmd);

    const outStat = await readFile(outPath);
    console.log(`  wrote ${outPath} (${(outStat.length / 1024 / 1024).toFixed(1)} MB)`);
}

const only = process.argv.slice(2);
const selected = only.length > 0 ? LAYERS.filter((l) => only.includes(l.key) || only.includes(l.typeName)) : LAYERS;
if (selected.length === 0) {
    console.error(`Unknown layer(s): ${only.join(', ')}. Valid keys: ${LAYERS.map((l) => l.key).join(', ')}`);
    process.exit(1);
}

await mkdir(OUT_DIR, { recursive: true });
for (const layer of selected) {
    await processLayer(layer);
}
console.log('\nDone.');
