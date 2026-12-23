const UPPSALA = { center: { lat: 59.86, lng: 17.64 }, height: 0.12, width: 0.3, zoom: 12 };
/** What a new map shows, for measuring without moving the camera first. */
export const START_VIEW = { center: { lat: 53.5, lng: 10 }, height: 8, width: 14 };

/** Builds a scenario file that is larger than a normal exercise, always the same. */
export function createLargeScenario({ units = 500, arrows = 150, zones = 60, annotations = 40, phases = 1, area = UPPSALA } = {}) {
    const { center, height, width, zoom } = area;
    let seed = 7;
    const random = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    };
    const position = () => ({
        lat: center.lat + (random() - 0.5) * height,
        lng: center.lng + (random() - 0.5) * width,
    });
    const pick = (values) => values[Math.floor(random() * values.length)];
    const list = (count, create) => Array.from({ length: count }, (_, index) => create(index));

    return {
        scenarioName: 'Large exercise',
        timestamp: '2026-01-01T12:00:00.000Z',
        version: '1.0',
        slides: list(phases, (phase) => ({
            id: `phase-${phase + 1}`,
            name: `Phase ${phase + 1}`,
            ...(zoom ? { camera: { center, zoom } } : {}),
            state: {
                units: list(units, (index) => ({
                    id: `p${phase}-unit-${index}`,
                    faction: pick(['BLUE', 'RED', 'CIV']),
                    type: pick(['INFANTRY', 'ARMOR', 'RECON', 'ARTILLERY']),
                    position: position(),
                    label: `Unit ${index + 1}`,
                    status: 'ACTIVE',
                })),
                arrows: list(arrows, (index) => ({
                    id: `p${phase}-arrow-${index}`,
                    from: position(),
                    to: position(),
                    color: pick(['#3b82f6', '#ef4444']),
                    arrowType: pick(['MOVEMENT', 'ATTACK']),
                })),
                zones: list(zones, (index) => ({
                    id: `p${phase}-zone-${index}`,
                    type: 'CIRCLE',
                    position: position(),
                    radius: 100 + random() * 400,
                    color: '#f59e0b',
                    label: `Zone ${index + 1}`,
                })),
                annotations: list(annotations, (index) => ({
                    id: `p${phase}-note-${index}`,
                    position: position(),
                    text: `Note ${index + 1}`,
                    color: '#ffffff',
                })),
                rulers: [],
                drawings: [],
                mapImages: [],
                environment: { time: '1200', weather: 'CLEAR', windSpeed: 5, visibility: 10000, civilianPattern: 'NORMAL' },
                notes: '',
                roe: '',
            },
        })),
    };
}
