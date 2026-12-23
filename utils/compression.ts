/**
 * Compression of scenario JSON with the browser's CompressionStream.
 */

const BASE64_CHUNK_SIZE = 0x8000;

const TOO_LARGE_MESSAGE = 'Scenario file expands beyond the maximum allowed size.';

function getUtf8ByteLength(value: string): number {
    return new TextEncoder().encode(value).length;
}

function bytesToBase64(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.length; i += BASE64_CHUNK_SIZE) {
        const chunk = bytes.subarray(i, i + BASE64_CHUNK_SIZE);
        binary += String.fromCharCode(...chunk);
    }
    return btoa(binary);
}

/**
 * Sends bytes through a (de)compression stream and collects the result.
 * Writing and reading must happen at the same time: the stream stops accepting
 * input until someone reads its output.
 */
async function pipeBytes(
    bytes: Uint8Array<ArrayBuffer>,
    stream: CompressionStream | DecompressionStream,
    maxBytes: number = Number.POSITIVE_INFINITY,
): Promise<Uint8Array<ArrayBuffer>> {
    const writer = stream.writable.getWriter();
    const written = writer.write(bytes).then(() => writer.close());
    // A broken stream is reported by the reader below.
    written.catch(() => undefined);

    const chunks: Uint8Array[] = [];
    let totalLength = 0;
    const reader = stream.readable.getReader();
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalLength += value.length;
        if (totalLength > maxBytes) {
            void reader.cancel().catch(() => undefined);
            throw new Error(TOO_LARGE_MESSAGE);
        }
        chunks.push(value);
    }

    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
        result.set(chunk, offset);
        offset += chunk.length;
    }
    return result;
}

/**
 * Compresses a string using gzip via the native CompressionStream API.
 * Returns a base64-encoded string.
 *
 * Browser support: Chrome 80+, Edge 80+, Safari 16.4+, Firefox 113+
 */
export async function compressString(input: string): Promise<string> {
    if (typeof CompressionStream === 'undefined') {
        // Fallback: return original if CompressionStream not available
        return input;
    }
    return bytesToBase64(await pipeBytes(new TextEncoder().encode(input), new CompressionStream('gzip')));
}

/**
 * Decompresses a gzip-compressed base64 string.
 */
export async function decompressString(compressed: string, maxBytes?: number): Promise<string> {
    if (typeof DecompressionStream === 'undefined') {
        throw new Error('Compressed scenario files are not supported in this browser.');
    }

    try {
        const bytes = Uint8Array.from(atob(compressed), (char) => char.charCodeAt(0));
        return new TextDecoder().decode(await pipeBytes(bytes, new DecompressionStream('gzip'), maxBytes));
    } catch (error) {
        if (error instanceof Error && error.message === TOO_LARGE_MESSAGE) throw error;
        throw new Error('Failed to decompress scenario file.');
    }
}

/**
 * Compresses scenario JSON for export.
 * Adds a header to identify compressed format.
 */
export async function compressScenarioJson(scenario: unknown): Promise<string> {
    const json = JSON.stringify(scenario);

    // Only compress if beneficial (small scenarios may not benefit)
    if (json.length < 1024) {
        return json;
    }

    const compressed = await compressString(json);

    // Check if compression actually helped
    if (compressed.length >= json.length) {
        return json;
    }

    // Add header to identify compressed format
    return `COMPRESSED:${compressed}`;
}

/**
 * Decompresses scenario JSON.
 * Handles both compressed and uncompressed formats.
 */
export async function decompressScenarioJson<T = unknown>(
    input: string,
    maxJsonBytes: number = Number.POSITIVE_INFINITY
): Promise<T> {
    const parseWithSizeLimit = (json: string): T => {
        if (getUtf8ByteLength(json) > maxJsonBytes) {
            throw new Error(TOO_LARGE_MESSAGE);
        }
        return JSON.parse(json) as T;
    };

    if (input.startsWith('COMPRESSED:')) {
        const compressed = input.slice('COMPRESSED:'.length);
        const json = await decompressString(compressed, maxJsonBytes);
        return parseWithSizeLimit(json);
    }

    // Not compressed, parse directly
    return parseWithSizeLimit(input);
}

/**
 * Checks if CompressionStream API is available.
 */
export function isCompressionSupported(): boolean {
    return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
}
