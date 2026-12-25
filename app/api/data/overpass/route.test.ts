import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const query = (lat: number) => `[out:json][timeout:10];(node["amenity"="school"](around:500,${lat},18););out center;`;
const ask = (body: string, address = '203.0.113.1') => new NextRequest('http://localhost/api/data/overpass', {
  method: 'POST',
  body,
  headers: { 'x-forwarded-for': address },
});

describe('POST /api/data/overpass', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ elements: [{ id: 1, type: 'node' }] })));
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('answers from the cache the second time', async () => {
    const { POST } = await import('./route');
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await POST(ask(query(59)));
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ elements: [{ id: 1, type: 'node' }] });
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('passes on only the kinds of query the app uses', async () => {
    const { POST } = await import('./route');
    expect((await POST(ask('[out:json];node;out;'))).status).toBe(400);
    expect((await POST(ask('x'.repeat(5000)))).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('limits each address by itself', async () => {
    const { POST } = await import('./route');
    for (let index = 0; index < 60; index += 1) {
      expect((await POST(ask(query(index)))).status).toBe(200);
    }
    const refused = await POST(ask(query(61)));
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect((await POST(ask(query(1)))).status).toBe(200);
    expect((await POST(ask(query(61), '203.0.113.2'))).status).toBe(200);
  });
});
