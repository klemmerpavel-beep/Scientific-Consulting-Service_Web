import { prisma } from './db.ts';
import { HISTORY_DAYS, contactKey, judgeHistory, mailboxDomains, type ContactHistory } from './lead-history.ts';

/** Предел строк на одну сверку: приём не должен зависеть от размера базы. */
const MAX_ROWS = 1000;

/**
 * История контакта по базе (решение Р-1087). База грубо отбирает строки по
 * первому знаку и домену (у телефона — по последней цифре), точную сверку
 * делает `contactKey`. Ошибка чтения приём не останавливает: история пуста.
 */
export async function contactHistory(
  lead: { readonly form: string; readonly contactKind: string; readonly contact: string },
  now: Date = new Date(),
): Promise<ContactHistory> {
  if (lead.form === 'review') return 'none';
  const key = contactKey(lead.contactKind, lead.contact);
  if (key === null) return 'none';
  try {
    const phone = lead.contactKind === 'phone';
    const domains = phone ? [] : mailboxDomains(key.slice(key.lastIndexOf('@') + 1));
    const rows = await prisma.lead.findMany({
      where: {
        createdAt: { gte: new Date(now.getTime() - HISTORY_DAYS * 86_400_000) },
        form: { not: 'review' },
        contactKind: lead.contactKind,
        ...(phone
          ? { contact: { endsWith: key.slice(-1) } }
          : {
              OR: domains.map((domain) => ({
                contact: { startsWith: key[0]!, endsWith: `@${domain}`, mode: 'insensitive' as const },
              })),
            }),
      },
      orderBy: { createdAt: 'desc' },
      take: MAX_ROWS,
      select: { id: true, status: true, createdAt: true, contact: true },
    });
    const same = rows.filter((row) => contactKey(lead.contactKind, row.contact) === key);
    if (same.length === 0) return 'none';

    // У кого есть кабинет, тот клиент или сотрудник, а не робот.
    if (!phone) {
      const user = await prisma.user.findFirst({
        where: { email: lead.contact.trim().toLowerCase() },
        select: { id: true },
      });
      if (user !== null) return 'trusted';
    }

    const events = await prisma.auditEvent.findMany({
      where: { objectType: 'Lead', objectId: { in: same.map((row) => row.id) }, action: 'LEAD_STATUS_CHANGED' },
      orderBy: { occurredAt: 'asc' },
      select: { objectId: true, payload: true },
    });
    const staff = new Map<string, string>();
    for (const { objectId, payload } of events) {
      const to = (payload as { to?: unknown } | null)?.to;
      if (objectId !== null && typeof to === 'string') staff.set(objectId, to);
    }
    return judgeHistory(same.map((row) => ({ ...row, staffStatus: staff.get(row.id) ?? null })), now);
  } catch (e) {
    console.error('[lead] история контакта не прочитана', e);
    return 'none';
  }
}
