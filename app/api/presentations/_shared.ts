import { NextRequest, NextResponse } from 'next/server';
import { RelayError } from '../../../services/presenterRelay/rooms';
import { isOriginAllowed } from '../../../utils/cors';

export function answer(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** Runs the work of a route, and turns what goes wrong into an answer the browser understands. */
export async function handle(request: NextRequest, work: () => Promise<Response> | Response): Promise<Response> {
  const origin = request.headers.get('origin');
  if (origin && !isOriginAllowed(origin, request)) return answer({ error: 'Origin not allowed' }, 403);
  try {
    return await work();
  } catch (error) {
    if (error instanceof RelayError) return answer({ error: error.message }, error.status);
    if (error instanceof SyntaxError) return answer({ error: 'The request could not be read.' }, 400);
    console.error('[Presentations]', error);
    return answer({ error: 'The presentation server failed.' }, 500);
  }
}

/** Reads a request of at most `maxBytes`, and stops when it turns out to be larger. */
export async function readJson(request: NextRequest, maxBytes: number): Promise<Record<string, unknown>> {
  const tooLarge = () => new RelayError(413, 'The message is too large.');
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) throw tooLarge();

  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new RelayError(400, 'The request could not be read.');
  return parsed as Record<string, unknown>;
}
