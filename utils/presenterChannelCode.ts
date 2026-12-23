const PRESENTATION_CHANNEL_CODE_PATTERN = /^[0-9a-f]{24}$/;

export function normalizePresenterChannelCode(value: string | null | undefined): string | null {
    const normalized = value?.trim().toLowerCase();
    if (!normalized || !PRESENTATION_CHANNEL_CODE_PATTERN.test(normalized)) {
        return null;
    }

    return normalized;
}

export function isPresenterChannelCode(value: string | null | undefined): boolean {
    return normalizePresenterChannelCode(value) !== null;
}
