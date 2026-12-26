import { NextResponse } from 'next/server';
import { leadTickets } from '../../../../lib/lead-ticket';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Метка формы заявки (решение Р-1085): без cookies и без записи в базу. */
export function GET() {
  return NextResponse.json(
    { ticket: leadTickets().issue() },
    { headers: { 'cache-control': 'no-store' } },
  );
}
