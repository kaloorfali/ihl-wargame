import { NextResponse } from 'next/server';
import { readBuildInfo } from './buildInfo';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const build = readBuildInfo();

  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    gitSha: build.gitSha,
    gitShaShort: build.gitShaShort,
    buildTime: build.buildTime,
    buildInfoSource: build.source,
  });
}
