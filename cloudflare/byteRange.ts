/**
 * The part of a file that the browser asked for. Cloudflare always sends whole files, and Safari does
 * not play a video from a server that does. Anything unusual gets the whole file, which is allowed.
 */
export async function sendPart(range: string | null, file: Response): Promise<Response> {
    const asked = /^bytes=(\d*)-(\d*)$/.exec(range ?? '');
    if (file.status !== 200 || !asked || (!asked[1] && !asked[2])) return file;

    const bytes = await file.arrayBuffer();
    const size = bytes.byteLength;
    // "-500" means the last 500 bytes.
    const start = asked[1] ? Number(asked[1]) : Math.max(0, size - Number(asked[2]));
    const end = asked[1] && asked[2] ? Math.min(Number(asked[2]), size - 1) : size - 1;
    const headers = new Headers(file.headers);
    headers.set('Accept-Ranges', 'bytes');
    headers.delete('Content-Length');
    if (start > end) {
        headers.set('Content-Range', `bytes */${size}`);
        return new Response(null, { status: 416, headers });
    }
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    return new Response(bytes.slice(start, end + 1), { status: 206, headers });
}
