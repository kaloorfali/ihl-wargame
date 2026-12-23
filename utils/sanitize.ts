/**
 * Security utilities for sanitizing user input
 * Prevents XSS attacks in HTML rendering contexts
 */

/**
 * Escapes HTML special characters to prevent XSS attacks
 * Use this when inserting user-controlled strings into HTML contexts
 *
 * @param str - The string to escape
 * @returns The escaped string safe for HTML insertion
 */
export function escapeHtml(str: string): string {
    if (typeof str !== 'string') {
        return '';
    }
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

/**
 * Valid CSS color formats for validation
 * - Hex colors: #fff, #ffffff, #ffffffff (with alpha)
 * - RGB: rgb(255, 255, 255)
 * - RGBA: rgba(255, 255, 255, 0.5)
 * - HSL: hsl(360, 100%, 50%)
 * - HSLA: hsla(360, 100%, 50%, 0.5)
 * - Named colors: red, blue, transparent, etc.
 */
const CSS_COLOR_REGEX = /^(#[0-9A-Fa-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*[\d.]+\s*\)|hsl\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*\)|hsla\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*,\s*[\d.]+\s*\)|[a-zA-Z]+)$/;

/**
 * List of valid CSS named colors
 * Not exhaustive but covers common colors
 */
const VALID_NAMED_COLORS = new Set([
    'transparent', 'currentcolor', 'inherit',
    'black', 'white', 'red', 'green', 'blue', 'yellow', 'orange', 'purple', 'pink',
    'gray', 'grey', 'cyan', 'magenta', 'lime', 'maroon', 'navy', 'olive', 'teal',
    'aqua', 'fuchsia', 'silver', 'brown', 'coral', 'crimson', 'darkblue', 'darkgreen',
    'darkred', 'gold', 'indigo', 'ivory', 'khaki', 'lavender', 'lightblue', 'lightgreen',
    'lightgray', 'lightgrey', 'lightyellow', 'midnightblue', 'mintcream', 'mistyrose',
    'moccasin', 'oldlace', 'orangered', 'orchid', 'palegoldenrod', 'palegreen',
    'paleturquoise', 'papayawhip', 'peachpuff', 'peru', 'plum', 'powderblue',
    'rosybrown', 'royalblue', 'saddlebrown', 'salmon', 'sandybrown', 'seagreen',
    'seashell', 'sienna', 'skyblue', 'slateblue', 'slategray', 'slategrey', 'snow',
    'springgreen', 'steelblue', 'tan', 'thistle', 'tomato', 'turquoise', 'violet',
    'wheat', 'whitesmoke', 'yellowgreen'
]);

/**
 * Validates and sanitizes a CSS color string
 * Returns a safe default color if the input is invalid or potentially malicious
 *
 * @param color - The color string to validate
 * @param defaultColor - The default color to return if invalid (default: '#000000')
 * @returns A valid CSS color string
 */
export function sanitizeColor(color: string, defaultColor: string = '#000000'): string {
    if (typeof color !== 'string') {
        return defaultColor;
    }

    const trimmed = color.trim().toLowerCase();

    // Check for potential injection attempts
    if (trimmed.includes('javascript:') ||
        trimmed.includes('expression(') ||
        trimmed.includes('url(') ||
        trimmed.includes('<') ||
        trimmed.includes('>') ||
        trimmed.includes('"') ||
        trimmed.includes("'") ||
        trimmed.includes(';') ||
        trimmed.includes('{') ||
        trimmed.includes('}')) {
        return defaultColor;
    }

    // Check if it's a valid named color
    if (VALID_NAMED_COLORS.has(trimmed)) {
        return trimmed;
    }

    // Check against the regex pattern
    if (CSS_COLOR_REGEX.test(color.trim())) {
        return color.trim();
    }

    return defaultColor;
}

const SAFE_IMAGE_DATA_URI_REGEX = /^data:image\/(png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=\s]+$/i;
const UNSAFE_URL_CHARACTER_REGEX = /[\x00-\x1F\x7F<>"'`]/;

/**
 * Sanitizes a URL to prevent javascript: and data: protocol attacks.
 * Only allows http:, https:, and relative URLs.
 *
 * @param url - The URL to sanitize
 * @param allowDataUri - Whether to allow data: URIs (for images)
 * @returns A safe URL or empty string if invalid
 */
export function sanitizeUrl(url: string, allowDataUri: boolean = false): string {
    if (typeof url !== 'string') {
        return '';
    }

    const trimmed = url.trim();

    // Block javascript: protocol
    if (trimmed.toLowerCase().startsWith('javascript:')) {
        return '';
    }

    // Block vbscript: protocol
    if (trimmed.toLowerCase().startsWith('vbscript:')) {
        return '';
    }

    // Allow raster image data URIs only if explicitly enabled. SVG is intentionally
    // excluded because it can carry active content in some browser contexts.
    if (trimmed.toLowerCase().startsWith('data:')) {
        if (allowDataUri && SAFE_IMAGE_DATA_URI_REGEX.test(trimmed)) {
            return trimmed;
        }
        return '';
    }

    // Allow http:, https:, and relative URLs
    if (trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('/') ||
        trimmed.startsWith('./') ||
        trimmed.startsWith('../') ||
        !trimmed.includes(':')) {
        return trimmed;
    }

    return '';
}

/**
 * Sanitizes an image source URL for map overlays and imported scenario data.
 * Allows https, relative URLs, and raster image data URIs. Blocks SVG data
 * URIs, insecure/scriptable schemes, protocol-relative URLs, and markup-like characters.
 */
export function sanitizeImageSourceUrl(url: unknown): string {
    if (typeof url !== 'string') {
        return '';
    }

    const trimmed = url.trim();
    if (!trimmed || UNSAFE_URL_CHARACTER_REGEX.test(trimmed)) {
        return '';
    }

    const lower = trimmed.toLowerCase();
    if (lower.startsWith('data:')) {
        return SAFE_IMAGE_DATA_URI_REGEX.test(trimmed) ? trimmed : '';
    }

    if (trimmed.startsWith('//')) {
        return '';
    }

    if (lower.startsWith('http://')) {
        return '';
    }

    return sanitizeUrl(trimmed, false);
}

export function isSafeImageSourceUrl(url: unknown): url is string {
    return sanitizeImageSourceUrl(url) !== '';
}

/**
 * Creates a safe HTML string for use in map marker HTML
 * Escapes both the text content and validates the color
 *
 * @param text - The text to display (will be escaped)
 * @param color - The color to apply (will be validated)
 * @param additionalStyles - Additional CSS styles (should be static, not user-controlled)
 * @returns A safe HTML string
 */
export function createSafeDivIconHtml(
    text: string,
    color: string,
    additionalStyles: string = ''
): string {
    const safeText = escapeHtml(text);
    const safeColor = sanitizeColor(color);
    return `<div style="color:${safeColor};${additionalStyles}">${safeText}</div>`;
}

/**
 * Normalizes plain user-controlled text for storage in app state.
 * This removes unsafe control characters and caps length without HTML-escaping,
 * so renderers can still escape for their specific output context.
 */
export function sanitizePlainText(
    text: string,
    options: {
        maxLength?: number;
        allowNewlines?: boolean;
    } = {}
): string {
    const { maxLength = 10000, allowNewlines = false } = options;

    if (typeof text !== 'string') {
        return '';
    }

    let result = text;

    // Remove null bytes, terminal controls, and bidi override controls.
    result = result.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u202A-\u202E\u2066-\u2069]/g, '');

    if (!allowNewlines) {
        result = result.replace(/[\r\n]/g, ' ');
    } else {
        result = result.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    }

    result = result.trim();
    if (result.length > maxLength) {
        result = result.slice(0, maxLength);
    }

    return result;
}

/**
 * Sanitizes user text input by:
 * - Trimming whitespace
 * - Removing control characters
 * - Limiting length
 * - Optionally allowing only certain characters
 *
 * @param text - The text to sanitize
 * @param options - Sanitization options
 * @returns Sanitized text
 */
export function sanitizeText(
    text: string,
    options: {
        maxLength?: number;
        allowNewlines?: boolean;
        allowHtml?: boolean;
    } = {}
): string {
    const { maxLength = 10000, allowNewlines = false, allowHtml = false } = options;

    if (typeof text !== 'string') {
        return '';
    }

    let result = text;

    // Remove null bytes and other dangerous control characters
    result = result.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

    // Handle newlines
    if (!allowNewlines) {
        result = result.replace(/[\r\n]/g, ' ');
    } else {
        // Normalize line endings to \n
        result = result.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    }

    // Escape HTML if not allowed
    if (!allowHtml) {
        result = escapeHtml(result);
    }

    // Trim and limit length
    result = result.trim();
    if (result.length > maxLength) {
        result = result.slice(0, maxLength);
    }

    return result;
}

/**
 * Sanitizes a unit/entity label
 * More restrictive than general text - no special characters
 */
export function sanitizeLabel(label: string, maxLength: number = 100): string {
    if (typeof label !== 'string') {
        return '';
    }

    // Allow alphanumeric, spaces, hyphens, and basic punctuation
    let result = label.replace(/[^\w\s\-.,()[\]]/g, '');

    // Collapse multiple spaces
    result = result.replace(/\s+/g, ' ').trim();

    // Limit length
    if (result.length > maxLength) {
        result = result.slice(0, maxLength);
    }

    return result;
}
