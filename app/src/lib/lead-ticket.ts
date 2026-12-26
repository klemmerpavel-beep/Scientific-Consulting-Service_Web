import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Метка формы заявки (решение Р-1085).
 *
 * Время заполнения (`elapsed`) присылает браузер, и робот пишет в него любое
 * число. Метку выдаёт и подписывает сервер: по ней видно, что форму
 * действительно открывали, когда это было и что метка не предъявлена дважды.
 *
 * Внутри — время выдачи и случайное число. Ни адреса, ни признаков браузера
 * в метке нет, в cookie и хранилище браузера она не пишется: персональных
 * данных она не добавляет, Политика и согласие не меняются.
 *
 * Робота, который открывает страницу настоящим браузером, метка не ловит.
 */

export type TicketState = 'ok' | 'missing' | 'forged' | 'early' | 'expired' | 'reused';

/** Быстрее человек не заполнит и одного поля; порог ниже 1200 мс у `elapsed`:
 *  выдача и отправка метки занимают время в сети. */
export const TICKET_MIN_AGE_MS = 1000;
/** Сутки: вкладку оставляют до вечера. Форма меняет метку раньше сама. */
export const TICKET_TTL_MS = 24 * 60 * 60 * 1000;

const NAME = /^([0-9a-z]{1,12})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{43})$/;

/**
 * Ключ выводится из секрета кабинета, сам секрет в подписи не участвует.
 * Без секрета приём заявок не останавливается: ключ случайный, до
 * перезапуска процесса.
 */
export function ticketKey(secret: string | undefined): Buffer {
  const base = secret && secret.length >= 32 ? secret : randomBytes(32);
  return createHmac('sha256', base).update('prodisser:lead-ticket:v1').digest();
}

export class LeadTickets {
  readonly #key: Buffer;
  readonly #maxUsed: number;
  /** Предъявленные метки: метка → время выдачи. Память процесса, как у
   *  счётчика частоты: приложение работает одним процессом. */
  readonly #used = new Map<string, number>();

  constructor(key: Buffer, maxUsed = 5000) {
    this.#key = key;
    this.#maxUsed = maxUsed;
  }

  #sign(body: string): string {
    return createHmac('sha256', this.#key).update(body).digest('base64url');
  }

  issue(now: number = Date.now()): string {
    const body = `${now.toString(36)}.${randomBytes(12).toString('base64url')}`;
    return `${body}.${this.#sign(body)}`;
  }

  /** Проверить и погасить. Гасится только годная метка. */
  redeem(ticket: string, now: number = Date.now()): TicketState {
    if (ticket === '') return 'missing';
    const parts = NAME.exec(ticket);
    if (parts === null) return 'forged';
    const expected = Buffer.from(this.#sign(`${parts[1]}.${parts[2]}`));
    if (!timingSafeEqual(expected, Buffer.from(parts[3]!))) return 'forged';
    const issued = parseInt(parts[1]!, 36);
    const age = now - issued;
    if (age > TICKET_TTL_MS) return 'expired';
    if (this.#used.has(ticket)) return 'reused';
    if (age < TICKET_MIN_AGE_MS) return 'early';
    this.#used.set(ticket, issued);
    this.#evict(now);
    return 'ok';
  }

  /** Вернуть метку: заявка не записалась, человек отправит её ещё раз. */
  release(ticket: string): void {
    this.#used.delete(ticket);
  }

  #evict(now: number): void {
    if (this.#used.size <= this.#maxUsed) return;
    for (const [key, issued] of this.#used) {
      if (now - issued > TICKET_TTL_MS) this.#used.delete(key);
    }
    for (const key of this.#used.keys()) {
      if (this.#used.size <= this.#maxUsed) break;
      this.#used.delete(key);
    }
  }
}

/**
 * Один набор меток на процесс. Next собирает маршруты раздельно, и модульная
 * переменная у выдачи и приёма была бы своя: без секрета их ключи разошлись бы.
 */
const shared = globalThis as typeof globalThis & { __pdLeadTickets?: LeadTickets };

export function leadTickets(): LeadTickets {
  shared.__pdLeadTickets ??= new LeadTickets(ticketKey(process.env.SESSION_SECRET));
  return shared.__pdLeadTickets;
}
