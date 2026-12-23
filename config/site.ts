/**
 * Where this installation lives.
 *
 * Everything here comes from the environment so the app can run on any domain.
 * With nothing set it works on localhost.
 */

const normalizeOrigin = (value: string | undefined): string | undefined => {
    const trimmed = value?.trim();
    if (!trimmed) return undefined;
    try {
        const url = new URL(trimmed);
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : undefined;
    } catch {
        return undefined;
    }
};

/** Public origin of the app, or undefined when it has not been configured. */
export const CONFIGURED_SITE_ORIGIN = normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL);

/** Public origin used for canonical links, sitemap and social images. */
export const SITE_ORIGIN = CONFIGURED_SITE_ORIGIN ?? 'http://localhost:6001';

/** Google Analytics id. Analytics is off unless this is set. */
export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || undefined;

export interface SiteContact {
    label: string;
    email: string;
}

/** Reads "Label: address, Label: address". */
export const parseContacts = (value: string | undefined): SiteContact[] => (value ?? '').split(',').flatMap((entry) => {
    const [, label, email] = /^\s*([^:]+?)\s*:\s*([^\s:@]+@[^\s:@]+)\s*$/.exec(entry) ?? [];
    return label && email ? [{ label, email }] : [];
});

/** Shown on the landing, About and Learn pages. The contact menu is hidden when this is empty. */
export const SITE_CONTACTS = parseContacts(process.env.NEXT_PUBLIC_CONTACTS);

/** Origins allowed to call the API, in addition to the app's own origin. */
export const getConfiguredOrigins = (): string[] => {
    const extra = (process.env.ALLOWED_ORIGINS ?? '').split(',').map(normalizeOrigin);
    return [...new Set([normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL), ...extra])]
        .filter((origin): origin is string => Boolean(origin));
};
