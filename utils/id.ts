/**
 * Generates a unique ID using crypto.randomUUID() with fallback.
 * This replaces Date.now() which can cause ID collisions when creating multiple items quickly.
 */
export function generateId(): string {
    // Use crypto.randomUUID() if available (modern browsers)
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    // Fallback for older environments: combine timestamp with random string
    return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}
