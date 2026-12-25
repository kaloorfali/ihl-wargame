import type { ComponentProps } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import InfoPanel from './InfoPanel';
import { DEFAULT_FACTIONS, DEFAULT_UNIT_DEFINITIONS, INITIAL_STATE } from '../constants';
import type { MapArrow, MapBuildingClassification, MapUnit, ScenarioState } from '../types';
import { normalizeSelectionGroups, setSingleSelection } from '../utils/selection';

vi.mock('./infopanel/EditableSection', () => ({
    default: ({ title, value }: { title: string; value?: string }) => (
        <div data-testid={`editable-${title}`}>{title}:{value || ''}</div>
    ),
}));

vi.mock('./infopanel/ForceDisposition', () => ({
    default: () => <div>ForceDisposition</div>,
}));

vi.mock('../services/routing', async () => {
    const actual = await vi.importActual<typeof import('../services/routing')>('../services/routing');
    return {
        ...actual,
        resolveRouteArrowFields: vi.fn(async (input: Parameters<typeof actual.resolveRouteArrowFields>[0]) => ({
            ...actual.buildRouteArrowFields({
                ...input,
                status: 'READY',
                provider: 'test-route',
            }),
        })),
    };
});

const OriginalFileReader = global.FileReader;

class MockFileReader {
    public onload: ((event: { target: { result: string } }) => void) | null = null;
    public onerror: (() => void) | null = null;
    public onabort: (() => void) | null = null;

    readAsDataURL(file: File) {
        const mimeType = file.type || 'text/plain';
        const payload = `data:${mimeType};base64,${btoa(file.name)}`;
        setTimeout(() => {
            this.onload?.({ target: { result: payload } });
        }, 0);
    }
}

beforeAll(() => {
    global.FileReader = MockFileReader as unknown as typeof FileReader;
});

afterAll(() => {
    global.FileReader = OriginalFileReader;
});

const baseUnit: MapUnit = {
    id: 'unit-1',
    faction: DEFAULT_FACTIONS[0].id,
    type: DEFAULT_UNIT_DEFINITIONS[0].id,
    position: { lat: 59.33, lng: 18.06 },
    status: 'ACTIVE',
};

const baseArrow: MapArrow = {
    id: 'arrow-1',
    from: { lat: 59.33, lng: 18.06 },
    to: { lat: 59.34, lng: 18.07 },
    color: '#ef4444',
    arrowType: 'ATTACK',
    targetDescription: 'Enemy position',
};

const createBuilding = (
    id: string,
    overrides: Partial<MapBuildingClassification> = {},
): MapBuildingClassification => ({
    id,
    footprint: [
        { lat: 59.331, lng: 18.059 },
        { lat: 59.331, lng: 18.061 },
        { lat: 59.329, lng: 18.061 },
        { lat: 59.329, lng: 18.059 },
    ],
    centroid: { lat: 59.33, lng: 18.06 },
    legalStatus: 'UNKNOWN',
    controlStatus: 'UNKNOWN',
    militaryUse: 'UNKNOWN',
    source: 'MANUAL',
    color: '#ef4444',
    updatedAt: 1000,
    ...overrides,
});

function buildState(overrides: Partial<ScenarioState> = {}): ScenarioState {
    return {
        ...INITIAL_STATE,
        ...overrides,
        units: overrides.units ?? [],
        arrows: overrides.arrows ?? [],
        annotations: overrides.annotations ?? [],
        rulers: overrides.rulers ?? [],
        drawings: overrides.drawings ?? [],
        mapImages: overrides.mapImages ?? [],
        zones: overrides.zones ?? [],
        missionBinder: overrides.missionBinder ?? [],
        environment: {
            ...INITIAL_STATE.environment,
            ...(overrides.environment ?? {}),
        },
        notes: overrides.notes ?? '',
        operationalNotes: overrides.operationalNotes ?? '',
        roe: overrides.roe ?? '',
    };
}

function buildProps(overrides: Partial<ComponentProps<typeof InfoPanel>> = {}): ComponentProps<typeof InfoPanel> {
    return {
        currentState: buildState(),
        selection: null,
        onUpdateState: vi.fn(),
        onUpdateNotes: vi.fn(),
        onUpdateOperationalNotes: vi.fn(),
        onUpdateROE: vi.fn(),
        colorMode: 'STANDARD',
        unitDefinitions: DEFAULT_UNIT_DEFINITIONS,
        uiTheme: 'DARK',
        mapTheme: 'DARK',
        factions: DEFAULT_FACTIONS,
        lintResults: [],
        readOnly: false,
        ...overrides,
    };
}

describe('InfoPanel', () => {
    it('renders four stable tabs and auto-switches to SELECTION when a unit is selected', () => {
        const { rerender } = render(<InfoPanel {...buildProps()} />);

        expect(screen.getByRole('button', { name: 'OVERVIEW' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'SELECTION' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'MISSION' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'ENVIRONMENT' })).toBeInTheDocument();
        expect(screen.getByText('ForceDisposition')).toBeInTheDocument();

        rerender(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({ units: [baseUnit] }),
                    selection: setSingleSelection('UNIT', ['unit-1']),
                })}
            />
        );

        expect(screen.getByLabelText('Range')).toBeInTheDocument();
    });

    it('shows the arrow editor in SELECTION and an empty state when the arrow disappears', async () => {
        const selection = setSingleSelection('ARROW', ['arrow-1']);
        const { rerender } = render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({ arrows: [baseArrow] }),
                    selection,
                })}
            />
        );

        expect(screen.queryByRole('button', { name: 'ARROW' })).not.toBeInTheDocument();
        expect(screen.getByText('Vector')).toBeInTheDocument();

        rerender(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({ arrows: [] }),
                    selection,
                })}
            />
        );

        await waitFor(() => {
            expect(screen.getByText('Vector Unavailable')).toBeInTheDocument();
        });
    });

    it('keeps the current tab when arrows change but the selection did not', () => {
        const selection = setSingleSelection('UNIT', ['unit-1']);
        const { rerender } = render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({
                        units: [baseUnit],
                        arrows: [baseArrow],
                    }),
                    selection,
                })}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'MISSION' }));
        expect(screen.getByText(/Mission Binder/i)).toBeInTheDocument();

        rerender(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({
                        units: [baseUnit],
                        arrows: [{ ...baseArrow, label: 'Updated label' }],
                    }),
                    selection,
                })}
            />
        );

        expect(screen.getByText(/Mission Binder/i)).toBeInTheDocument();
        expect(screen.queryByText('Formation')).not.toBeInTheDocument();
    });

    it('renders the selected-arrow risk summary in arrow context', () => {
        render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({ arrows: [baseArrow] }),
                    selection: setSingleSelection('ARROW', ['arrow-1']),
                    lintResults: [{
                        id: 'arrow-1',
                        riskLevel: 'HIGH',
                        warning: 'Protected hospital nearby',
                        citation: 'GC IV Art. 18',
                    }, {
                        id: 'arrow-1:unit-range:civ-1',
                        riskLevel: 'MEDIUM',
                        warning: 'Civilian harm radius overlap',
                        citation: 'AP I Art. 57',
                    }],
                })}
            />
        );

        expect(screen.getByText('Protected Sites Nearby')).toBeInTheDocument();
        expect(screen.getByText('Protected hospital nearby')).toBeInTheDocument();
        expect(screen.getByText('Civilian harm radius overlap')).toBeInTheDocument();
    });

    it('updates selected movement vectors from the intelligence panel controls', () => {
        const onUpdateState = vi.fn();
        const movementArrow: MapArrow = {
            ...baseArrow,
            arrowType: 'MOVEMENT',
            pathMode: 'STRAIGHT',
            strokeWidth: 4,
        };

        render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({ arrows: [movementArrow] }),
                    selection: setSingleSelection('ARROW', ['arrow-1']),
                    arrowThickness: 5,
                    onUpdateState,
                })}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /route/i }));

        expect(onUpdateState).toHaveBeenCalledWith(expect.objectContaining({
            arrows: [expect.objectContaining({
                id: 'arrow-1',
                arrowType: 'MOVEMENT',
                pathMode: 'ROUTED',
                routeStatus: 'PENDING',
            })],
        }));
    });

    it('updates selected vector width from the intelligence panel', () => {
        const onUpdateState = vi.fn();

        render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({ arrows: [{ ...baseArrow, arrowType: 'MOVEMENT' }] }),
                    selection: setSingleSelection('ARROW', ['arrow-1']),
                    onUpdateState,
                })}
            />
        );

        fireEvent.change(screen.getByLabelText('Vector width'), { target: { value: '9' } });

        expect(onUpdateState).toHaveBeenCalledWith(expect.objectContaining({
            arrows: [expect.objectContaining({
                id: 'arrow-1',
                strokeWidth: 9,
            })],
        }));
    });

    it('explains building status counters with tooltip affordances', () => {
        render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({
                        buildingClassifications: [
                            createBuilding('building-a', { legalStatus: 'PROTECTED_MEDICAL' }),
                        ],
                    }),
                })}
            />
        );

        expect(screen.getByLabelText(/Classified buildings: Buildings that have been marked/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/Protected buildings: Classified buildings with protected legal status/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/Buildings in strike areas: Classified buildings that fall inside/i)).toBeInTheDocument();
    });

    it('shows bulk building controls for multiple selected buildings', async () => {
        const onUpdateState = vi.fn();
        const buildingA = createBuilding('building-a', { label: 'Alpha' });
        const buildingB = createBuilding('building-b', { label: 'Bravo' });

        render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({ buildingClassifications: [buildingA, buildingB] }),
                    selection: setSingleSelection('BUILDING', ['building-a', 'building-b']),
                    onUpdateState,
                })}
            />
        );

        expect(await screen.findByText('2 BUILDINGS SELECTED')).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('Shared Label'), { target: { value: 'Hospital Block' } });

        expect(onUpdateState).toHaveBeenCalledWith(expect.objectContaining({
            buildingClassifications: [
                expect.objectContaining({ id: 'building-a', label: 'Hospital Block' }),
                expect.objectContaining({ id: 'building-b', label: 'Hospital Block' }),
            ],
        }));
    });

    it('bulk-updates selected building classification fields', async () => {
        const onUpdateState = vi.fn();
        const buildingA = createBuilding('building-a');
        const buildingB = createBuilding('building-b');

        render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({ buildingClassifications: [buildingA, buildingB] }),
                    selection: setSingleSelection('BUILDING', ['building-a', 'building-b']),
                    onUpdateState,
                })}
            />
        );

        expect(await screen.findByText('2 BUILDINGS SELECTED')).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('Legal Status'), { target: { value: 'PROTECTED_MEDICAL' } });

        expect(onUpdateState).toHaveBeenCalledWith(expect.objectContaining({
            buildingClassifications: [
                expect.objectContaining({ id: 'building-a', legalStatus: 'PROTECTED_MEDICAL' }),
                expect.objectContaining({ id: 'building-b', legalStatus: 'PROTECTED_MEDICAL' }),
            ],
        }));
    });

    it('shows a mixed-selection summary instead of unit editing controls', () => {
        render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({
                        units: [baseUnit],
                        arrows: [baseArrow],
                    }),
                    selection: normalizeSelectionGroups({
                        UNIT: ['unit-1'],
                        ARROW: ['arrow-1'],
                    }),
                })}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'SELECTION' }));

        expect(screen.getByText('Mixed Selection')).toBeInTheDocument();
        expect(screen.getByText(/1 unit, 1 vector/i)).toBeInTheDocument();
    });

    it('updates the selected unit range', () => {
        const onUpdateState = vi.fn();
        render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({ units: [baseUnit] }),
                    selection: setSingleSelection('UNIT', ['unit-1']),
                    onUpdateState,
                })}
            />
        );

        fireEvent.change(screen.getByLabelText('Range'), { target: { value: '1200' } });

        expect(onUpdateState).toHaveBeenCalledWith(expect.objectContaining({
            units: [expect.objectContaining({
                id: 'unit-1',
                rangeMeters: 1200,
            })],
        }));
    });

    it('updates the selected unit range purpose', () => {
        const onUpdateState = vi.fn();
        render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({ units: [baseUnit] }),
                    selection: setSingleSelection('UNIT', ['unit-1']),
                    onUpdateState,
                })}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Range purpose: Harm radius' }));

        expect(onUpdateState).toHaveBeenCalledWith(expect.objectContaining({
            units: [expect.objectContaining({
                id: 'unit-1',
                rangePurpose: 'HARM_RADIUS',
            })],
        }));
    });

    it('preserves zero-value environment readouts instead of falling back to defaults', () => {
        render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({
                        environment: {
                            ...INITIAL_STATE.environment,
                            windSpeed: 0,
                            visibility: 0,
                        },
                    }),
                })}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'ENVIRONMENT' }));

        expect(screen.getByText('0 km/h')).toBeInTheDocument();
        expect(screen.getByText('0 m')).toBeInTheDocument();
    });

    it('edits operations time with minute precision', () => {
        const onUpdateState = vi.fn();
        render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({
                        environment: {
                            ...INITIAL_STATE.environment,
                            time: '1200',
                        },
                    }),
                    onUpdateState,
                })}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'ENVIRONMENT' }));
        fireEvent.click(screen.getByTitle('Edit Environment'));
        fireEvent.change(screen.getByLabelText(/operations time/i), { target: { value: '18:45' } });

        expect(onUpdateState).toHaveBeenCalledWith(expect.objectContaining({
            environment: expect.objectContaining({
                time: '1845',
            }),
        }));
    });

    it('keeps minutes when the operations hour slider changes', () => {
        const onUpdateState = vi.fn();
        render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({
                        environment: {
                            ...INITIAL_STATE.environment,
                            time: '1845',
                        },
                    }),
                    onUpdateState,
                })}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'ENVIRONMENT' }));
        fireEvent.click(screen.getByTitle('Edit Environment'));
        fireEvent.change(screen.getByLabelText(/operations hour/i), { target: { value: '5' } });

        expect(onUpdateState).toHaveBeenCalledWith(expect.objectContaining({
            environment: expect.objectContaining({
                time: '0545',
            }),
        }));
    });

    it('uploads multiple mission binder files in one state update', async () => {
        const onUpdateState = vi.fn();
        const existingDoc = {
            name: 'existing.pdf',
            mimeType: 'application/pdf',
            data: 'abc123',
        };

        const { container } = render(
            <InfoPanel
                {...buildProps({
                    currentState: buildState({ missionBinder: [existingDoc] }),
                    onUpdateState,
                })}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'MISSION' }));

        const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
        const fileA = new File(['alpha'], 'alpha.txt', { type: 'text/plain' });
        const fileB = new File(['bravo'], 'bravo.pdf', { type: 'application/pdf' });

        fireEvent.change(fileInput, {
            target: {
                files: [fileA, fileB],
            },
        });

        await waitFor(() => {
            expect(onUpdateState).toHaveBeenCalledTimes(1);
        });

        const nextState = onUpdateState.mock.lastCall?.[0] as ScenarioState;
        expect(nextState.missionBinder).toHaveLength(3);
        expect(nextState.missionBinder?.map((doc) => doc.name)).toEqual(['existing.pdf', 'alpha.txt', 'bravo.pdf']);
    });
});
