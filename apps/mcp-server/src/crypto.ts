import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function randomToken(byteLength = 32): string {
    return randomBytes(byteLength).toString('base64url');
}

export function sha256(value: string): string {
    return createHash('sha256').update(value).digest('hex');
}

export function base64UrlSha256(value: string): string {
    return createHash('sha256').update(value).digest('base64url');
}

export function safeEqual(left: string, right: string): boolean {
    const leftBuffer = Buffer.from(left);
    const rightBuffer = Buffer.from(right);
    return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export function verifyPkce({
    verifier,
    challenge,
    method,
}: {
    verifier: string;
    challenge: string;
    method: string;
}): boolean {
    if (method !== 'S256') return false;
    return safeEqual(base64UrlSha256(verifier), challenge);
}

export function hashToken(token: string): string {
    return sha256(token);
}
