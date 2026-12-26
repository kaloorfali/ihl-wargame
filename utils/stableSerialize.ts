function normalizeForStableSerialize(value: unknown, seen: WeakSet<object>, leaveOut?: ReadonlySet<string>): unknown {
    if (value === null) return null;

    const valueType = typeof value;
    if (valueType === 'string' || valueType === 'number' || valueType === 'boolean') {
        return value;
    }

    if (valueType === 'undefined' || valueType === 'function' || valueType === 'symbol') {
        return null;
    }

    if (value instanceof Date) {
        return value.toISOString();
    }

    if (Array.isArray(value)) {
        return value.map((item) => normalizeForStableSerialize(item, seen, leaveOut));
    }

    if (valueType === 'object') {
        if (seen.has(value as object)) {
            return '[Circular]';
        }

        seen.add(value as object);
        const record = value as Record<string, unknown>;
        const ordered: Record<string, unknown> = {};
        const keys = Object.keys(record).sort((a, b) => a.localeCompare(b));

        for (const key of keys) {
            if (leaveOut?.has(key)) continue;
            const nextValue = record[key];
            if (typeof nextValue === 'undefined' || typeof nextValue === 'function' || typeof nextValue === 'symbol') {
                continue;
            }
            ordered[key] = normalizeForStableSerialize(nextValue, seen, leaveOut);
        }

        seen.delete(value as object);
        return ordered;
    }

    return null;
}

export function stableSerialize(value: unknown, leaveOut?: ReadonlySet<string>): string {
    return JSON.stringify(normalizeForStableSerialize(value, new WeakSet<object>(), leaveOut));
}
