import type { ColorMode, UiTheme } from '../types';

export const COLOR_MODE_ATTRIBUTE = 'data-ihl-color-mode';
export const COLOR_MODE_CLASS_PREFIX = 'ihl-color-mode-';

const COLOR_MODES: ColorMode[] = [
    'STANDARD',
    'PROTANOPIA',
    'DEUTERANOPIA',
    'TRITANOPIA',
    'HIGH_CONTRAST',
];

const colorModeClassName = (colorMode: ColorMode): string => (
    `${COLOR_MODE_CLASS_PREFIX}${colorMode.toLowerCase().replace(/_/g, '-')}`
);

export const getDocumentColorModeClassName = colorModeClassName;

export function applyDocumentDisplayAccessibility(uiTheme: UiTheme, colorMode: ColorMode): () => void {
    if (typeof document === 'undefined') {
        return () => undefined;
    }

    const roots = [document.documentElement, document.body];
    const modeClasses = COLOR_MODES.map(colorModeClassName);
    const activeModeClass = colorModeClassName(colorMode);

    roots.forEach((root) => {
        root.classList.toggle('light-theme', uiTheme === 'LIGHT');
        root.classList.remove(...modeClasses);
        root.classList.add(activeModeClass);
        root.setAttribute(COLOR_MODE_ATTRIBUTE, colorMode);
    });

    return () => {
        roots.forEach((root) => {
            root.classList.remove(...modeClasses);
            root.removeAttribute(COLOR_MODE_ATTRIBUTE);
            root.classList.remove('light-theme');
        });
    };
}
