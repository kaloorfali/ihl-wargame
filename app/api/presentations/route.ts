import { NextRequest } from 'next/server';
import { getPresenterRooms } from '../../../services/presenterRelay/rooms';
import { getClientAddress } from '../../../utils/requestRateLimit';
import { answer, handle, readJson } from './_shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Starts a presentation, or opens one again after the server has restarted. */
export async function POST(request: NextRequest) {
  return handle(request, async () => {
    const { hostKey, password } = await readJson(request, 4096);
    return answer(getPresenterRooms().open({ hostKey, password, address: getClientAddress(request) }));
  });
}
