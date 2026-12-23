/**
 * Lets the map overlay follow a pan or zoom with one CSS transform instead of
 * re-projecting every unit, arrow and zone in React on each frame.
 *
 * On a flat map a pan moves every point on screen by the same amount, and a
 * zoom moves them away from one point at the same rate. The tracker watches
 * three points that are far apart: if one shift and one scale explain where all
 * three went, the overlay can be transformed as a whole. Tilting, turning,
 * terrain and the globe move them in other ways, and the overlay is then
 * projected again.
 */
interface ScreenPosition {
    x: number;
    y: number;
}

interface WorldPosition {
    lat: number;
    lng: number;
}

export interface MotionProjection {
    screenToWorld(x: number, y: number): WorldPosition | null;
    worldToScreen(point: WorldPosition): ScreenPosition | null;
}

/** Transform for the overlay, relative to its top left corner. */
export interface OverlayMotion extends ScreenPosition {
    /** Exactly 1 for a plain pan. */
    scale: number;
}

interface Probe {
    world: WorldPosition;
    screen: ScreenPosition;
}

const PROBE_POSITIONS = [[0.15, 0.15], [0.85, 0.85], [0.5, 0.5]] as const;
/** Largest error, in pixels, that still counts as an even movement. */
const TOLERANCE_PX = 0.4;

export class OverlayMotionTracker {
    private probes: Probe[] = [];
    private origin: ScreenPosition = { x: 0, y: 0 };

    /** Remember where the probes are now that the overlay matches the map. */
    anchor(projection: MotionProjection, rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>): void {
        this.probes = [];
        if (!(rect.width > 0) || !(rect.height > 0)) return;

        const probes: Probe[] = [];
        for (const [fx, fy] of PROBE_POSITIONS) {
            const world = projection.screenToWorld(rect.left + rect.width * fx, rect.top + rect.height * fy);
            const screen = world && projection.worldToScreen(world);
            if (!world || !screen) return;
            probes.push({ world, screen });
        }
        this.origin = { x: rect.left, y: rect.top };
        this.probes = probes;
    }

    /** Movement since the last anchor, or null when the map did more than pan or zoom. */
    measure(projection: MotionProjection): OverlayMotion | null {
        if (this.probes.length === 0) return null;

        const now: ScreenPosition[] = [];
        for (const { world } of this.probes) {
            const screen = projection.worldToScreen(world);
            if (!screen || !Number.isFinite(screen.x) || !Number.isFinite(screen.y)) return null;
            now.push(screen);
        }

        const [first, second] = this.probes;
        const zoomed = Math.hypot(now[1].x - now[0].x, now[1].y - now[0].y)
            / Math.hypot(second.screen.x - first.screen.x, second.screen.y - first.screen.y);

        return this.fit(1, now) ?? this.fit(zoomed, now);
    }

    reset(): void {
        this.probes = [];
    }

    /** The shift that goes with this scale, if together they explain every probe. */
    private fit(scale: number, now: ScreenPosition[]): OverlayMotion | null {
        const shifts = this.probes.map(({ screen }, index) => ({
            x: now[index].x - this.origin.x - scale * (screen.x - this.origin.x),
            y: now[index].y - this.origin.y - scale * (screen.y - this.origin.y),
        }));
        const [shift] = shifts;
        const isEven = shifts.every(({ x, y }) => (
            Math.abs(x - shift.x) <= TOLERANCE_PX && Math.abs(y - shift.y) <= TOLERANCE_PX
        ));
        return isEven ? { ...shift, scale } : null;
    }
}
