import { sanitizeColor } from './sanitize';

export const DEFAULT_PEN_COLOR = '#ef4444';

export function resolvePenColor(selectedPenColor?: string | null): string {
    const trimmedColor = selectedPenColor?.trim();
    return sanitizeColor(trimmedColor || DEFAULT_PEN_COLOR, DEFAULT_PEN_COLOR);
}
