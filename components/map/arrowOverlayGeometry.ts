export type ScreenPoint = { x: number; y: number };

export const buildArrowHeadPoints = (
    tip: ScreenPoint,
    angle: number,
    headSize: number,
): string => {
    const headBase = {
        x: tip.x - Math.cos(angle) * headSize,
        y: tip.y - Math.sin(angle) * headSize,
    };
    const left = {
        x: headBase.x + Math.cos(angle + Math.PI / 2) * headSize * 0.45,
        y: headBase.y + Math.sin(angle + Math.PI / 2) * headSize * 0.45,
    };
    const right = {
        x: headBase.x + Math.cos(angle - Math.PI / 2) * headSize * 0.45,
        y: headBase.y + Math.sin(angle - Math.PI / 2) * headSize * 0.45,
    };

    return `${tip.x},${tip.y} ${left.x},${left.y} ${right.x},${right.y}`;
};

export const buildChevronPoints = (
    startPoint: ScreenPoint,
    endPoint: ScreenPoint,
    size: number,
): string[] => {
    const dx = endPoint.x - startPoint.x;
    const dy = endPoint.y - startPoint.y;
    const length = Math.hypot(dx, dy);
    if (length < size * 1.5) {
        return [];
    }

    const unitX = dx / length;
    const unitY = dy / length;
    const normalX = -unitY;
    const normalY = unitX;
    const spacing = Math.max(18, size * 1.8);
    const count = Math.max(1, Math.floor(length / spacing));

    return Array.from({ length: count }, (_, index) => {
        const t = (index + 1) / (count + 1);
        const centerX = startPoint.x + dx * t;
        const centerY = startPoint.y + dy * t;
        const tailX = centerX - unitX * size * 0.5;
        const tailY = centerY - unitY * size * 0.5;
        const tipX = centerX + unitX * size * 0.5;
        const tipY = centerY + unitY * size * 0.5;
        const leftX = tailX - normalX * size * 0.45;
        const leftY = tailY - normalY * size * 0.45;
        const rightX = tailX + normalX * size * 0.45;
        const rightY = tailY + normalY * size * 0.45;

        return `${leftX},${leftY} ${tipX},${tipY} ${rightX},${rightY}`;
    });
};

export const trimPolylineStart = (
    points: readonly ScreenPoint[],
    trimDistance: number,
): ScreenPoint[] => trimPolylineEnd([...points].reverse(), trimDistance).reverse();

export const trimPolylineEnd = (
    points: readonly ScreenPoint[],
    trimDistance: number,
): ScreenPoint[] => {
    if (points.length < 2 || trimDistance <= 0) {
        return [...points];
    }

    const nextPoints = [...points];
    let remaining = trimDistance;

    while (nextPoints.length >= 2 && remaining > 0) {
        const end = nextPoints[nextPoints.length - 1];
        const previous = nextPoints[nextPoints.length - 2];
        const dx = end.x - previous.x;
        const dy = end.y - previous.y;
        const length = Math.hypot(dx, dy);

        if (length <= 0) {
            nextPoints.pop();
            continue;
        }

        if (length > remaining) {
            const ratio = (length - remaining) / length;
            nextPoints[nextPoints.length - 1] = {
                x: previous.x + dx * ratio,
                y: previous.y + dy * ratio,
            };
            return nextPoints;
        }

        remaining -= length;
        nextPoints.pop();
    }

    return points.length > 0 ? [points[0], points[0]] : [];
};
