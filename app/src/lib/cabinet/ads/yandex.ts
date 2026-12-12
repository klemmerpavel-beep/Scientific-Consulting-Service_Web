/**
 * Показатели Яндекс Директа и Яндекс Метрики для «Рекламы» руководителя
 * (решение Р-1053; ответ владельца на квиз 12.12.2026 — «Показатели из
 * API»).
 *
 * Только чтение. Токены живут в переменных окружения сервера и в браузер не
 * уходят: экран — серверный, страница получает готовые числа. Без токена
 * источник не опрашивается вовсе, и экран показывает порядок подключения.
 *
 * - Директ: API v5 (адреса v501). `campaigns.get` — действующие состояния
 *   кампаний; отчёт `CAMPAIGN_PERFORMANCE_REPORT` по дням — показы, клики,
 *   расход в рублях без НДС, конверсии по ключевым целям кампании. Отчёт
 *   Директ может готовить в очереди (ответ 201/202 с `retryIn`): экран
 *   ждёт не дольше нескольких секунд и иначе говорит «готовится» — тот же
 *   запрос с тем же именем отчёта позже отдаёт готовое.
 * - Метрика: API отчётов. Визиты, посетители и достижения целей по
 *   источникам трафика и по страницам входа рекламного трафика; модель
 *   атрибуции — «Последний переход» (`last`): «Последний значимый» и
 *   модели «из Директа» Метрика отключила 20.05.2026
 *   (`marketing/research/07-директ-загрузка-и-api.md`, раздел 4). Номера целей находятся по идентификаторам
 *   JavaScript-событий через API управления: `lead` (Р-409) и
 *   промежуточные цели Р-1052.
 *
 * Ответы держатся в памяти процесса 15 минут: экран открывают несколько
 * раз в день, а баллы API Директа и лимиты Метрики не бесконечны.
 * Метрика видит только согласившихся на cookies посетителей, поэтому её
 * числа ниже числа заявок в кабинете — это расхождение экран называет.
 */

import crypto from 'node:crypto';

import { STEP_GOALS } from '../../metrika-goals.ts';

/** Цели Метрики, которые экран показывает, — в порядке воронки. */
export const GOALS = [
  { key: 'lead', label: 'Заявки' },
  { key: STEP_GOALS.request, label: 'Окно заявки' },
  { key: STEP_GOALS.question, label: 'Окно вопросов' },
  { key: STEP_GOALS.phone, label: 'Телефон' },
  { key: STEP_GOALS.telegram, label: 'Telegram' },
] as const;

export type GoalKey = (typeof GOALS)[number]['key'];

/** Периоды экрана, дней (включая сегодняшний). */
export const PERIODS = [7, 28] as const;
export type Period = (typeof PERIODS)[number];

const DIRECT_BASE = 'https://api.direct.yandex.com/json/v501/';
const METRIKA_STAT = 'https://api-metrika.yandex.net/stat/v1/data';
const METRIKA_MANAGEMENT = 'https://api-metrika.yandex.net/management/v1/counter/';
const TIMEOUT_MS = 10_000;
const REPORT_WAIT_MS = 8_000;
const CACHE_MS = 15 * 60_000;
const DAY = 86_400_000;

/**
 * Номер счётчика сайта, вписанный при сборке (Р-1029). Обращение к
 * переменной записано буквально: сборка подставляет значение, и в
 * работающем контейнере аргумента сборки уже нет.
 */
const BUILT_COUNTER = process.env.NEXT_PUBLIC_METRIKA_ID?.trim() || null;

export interface YandexConfig {
  readonly direct: { readonly token: string; readonly clientLogin: string | null } | null;
  readonly metrika: { readonly token: string; readonly counterId: string } | null;
}

/**
 * Настройки из окружения. Номер счётчика — `YANDEX_METRIKA_COUNTER_ID`,
 * иначе тот же номер, что стоит на сайте (`NEXT_PUBLIC_METRIKA_ID`, Р-1029):
 * из окружения или вписанный при сборке.
 */
export function yandexConfig(env: Readonly<Record<string, string | undefined>> = process.env): YandexConfig {
  const value = (name: string) => env[name]?.trim() || null;
  const directToken = value('YANDEX_DIRECT_TOKEN');
  const metrikaToken = value('YANDEX_METRIKA_TOKEN');
  const counterId = value('YANDEX_METRIKA_COUNTER_ID') ?? value('NEXT_PUBLIC_METRIKA_ID') ?? BUILT_COUNTER;
  return {
    direct: directToken === null ? null : { token: directToken, clientLogin: value('YANDEX_DIRECT_CLIENT_LOGIN') },
    metrika:
      metrikaToken === null || counterId === null || !/^\d+$/u.test(counterId)
        ? null
        : { token: metrikaToken, counterId },
  };
}

/** Период по московскому дню (UTC+3 круглый год): с — по, обе даты включительно. */
export function periodDates(now: Date, days: Period): { from: string; to: string } {
  const moscow = (time: number) => new Date(time + 3 * 3_600_000).toISOString().slice(0, 10);
  return { from: moscow(now.getTime() - (days - 1) * DAY), to: moscow(now.getTime()) };
}

/** Ошибка источника — словами для руководителя, без тела запроса и токена. */
export class SourceError extends Error {
  readonly source: 'Директ' | 'Метрика';
  readonly status: number | string;

  constructor(source: 'Директ' | 'Метрика', status: number | string, detail: string) {
    super(`${source}: ${detail}`);
    this.source = source;
    this.status = status;
  }
}

/** Отказ доступа — одной фразой: что проверить. */
function deniedText(status: number): string | null {
  if (status === 401) return 'токен не принят — он отозван или истёк; выпустите новый';
  if (status === 403) return 'у токена нет доступа к этим данным — проверьте права и учётную запись';
  return null;
}

/** Текст ошибки из ответа API, не длиннее двухсот знаков. */
async function apiMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: { error_string?: string; error_detail?: string };
      message?: string;
    };
    const text = body.error
      ? [body.error.error_string, body.error.error_detail].filter(Boolean).join(': ')
      : (body.message ?? '');
    return text.slice(0, 200);
  } catch {
    return '';
  }
}

type Fetch = typeof globalThis.fetch;
type Sleep = (ms: number) => Promise<void>;

async function request(fetchImpl: Fetch, url: string, init: RequestInit): Promise<Response> {
  return fetchImpl(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
}

async function failure(source: 'Директ' | 'Метрика', response: Response): Promise<SourceError> {
  const denied = deniedText(response.status);
  if (denied !== null) return new SourceError(source, response.status, denied);
  const message = await apiMessage(response);
  return new SourceError(source, response.status, `ответ ${response.status}${message ? ` — ${message}` : ''}`);
}

/* ─── Директ ─────────────────────────────────────────────────────────── */

export type CampaignState = 'ON' | 'OFF' | 'SUSPENDED' | 'ENDED' | 'CONVERTED' | 'ARCHIVED' | 'UNKNOWN';
export type CampaignModeration = 'ACCEPTED' | 'DRAFT' | 'MODERATION' | 'REJECTED' | 'UNKNOWN';

export interface DirectCampaign {
  readonly id: number;
  readonly name: string;
  readonly state: CampaignState;
  readonly status: CampaignModeration;
  readonly paymentAllowed: boolean;
  readonly impressions: number;
  readonly clicks: number;
  /** Рубли без НДС. */
  readonly cost: number;
  readonly conversions: number;
}

export interface DirectDay {
  readonly date: string;
  readonly cost: number;
  readonly clicks: number;
}

export interface DirectData {
  readonly campaigns: readonly DirectCampaign[];
  readonly days: readonly DirectDay[];
}

/** Состояние кампании словами экрана. */
export function campaignStateLabel(campaign: Pick<DirectCampaign, 'state' | 'status' | 'paymentAllowed'>): string {
  if (campaign.status === 'DRAFT') return 'Черновик';
  if (campaign.status === 'MODERATION') return 'На модерации';
  if (campaign.status === 'REJECTED') return 'Отклонена модерацией';
  if (campaign.state === 'ON') return campaign.paymentAllowed ? 'Идут показы' : 'Ждёт оплаты';
  if (campaign.state === 'SUSPENDED') return 'Остановлена';
  if (campaign.state === 'OFF') return campaign.paymentAllowed ? 'Показы не идут' : 'Ждёт оплаты';
  if (campaign.state === 'ENDED') return 'Завершена';
  if (campaign.state === 'ARCHIVED') return 'В архиве';
  return 'Состояние неизвестно';
}

/** Разбор отчёта TSV: первая строка — заголовки, «--» — пусто. */
export function parseTsv(text: string): Record<string, string | null>[] {
  const lines = text.split('\n').filter((line) => line.trim() !== '');
  const header = lines[0]?.split('\t') ?? [];
  return lines.slice(1).map((line) => {
    const cells = line.split('\t');
    return Object.fromEntries(header.map((name, i) => [name, cells[i] === undefined || cells[i] === '--' ? null : cells[i]]));
  });
}

/** Имя отчёта — отпечаток определения: Директ отказывает, если то же имя пришло с другими параметрами. */
export function reportName(definition: object): string {
  return 'pd-cab-' + crypto.createHash('sha1').update(JSON.stringify(definition)).digest('hex').slice(0, 16);
}

const num = (value: string | null | undefined) => {
  const parsed = Number(value);
  return value === null || value === undefined || !Number.isFinite(parsed) ? 0 : parsed;
};

/** Отчёт ещё готовится в очереди Директа. */
export class ReportPending extends Error {
  readonly retryIn: number;

  constructor(retryIn: number) {
    super('Отчёт Директа готовится');
    this.retryIn = retryIn;
  }
}

export async function readDirect(
  config: NonNullable<YandexConfig['direct']>,
  dates: { from: string; to: string },
  { fetchImpl = globalThis.fetch, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)) }: { fetchImpl?: Fetch; sleep?: Sleep } = {},
): Promise<DirectData> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.token}`,
    'Accept-Language': 'ru',
    'Content-Type': 'application/json; charset=utf-8',
  };
  if (config.clientLogin !== null) headers['Client-Login'] = config.clientLogin;

  const listed = await request(fetchImpl, DIRECT_BASE + 'campaigns', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      method: 'get',
      params: {
        SelectionCriteria: { States: ['ON', 'OFF', 'SUSPENDED', 'ENDED', 'CONVERTED'] },
        FieldNames: ['Id', 'Name', 'State', 'Status', 'StatusPayment'],
      },
    }),
  });
  if (!listed.ok) throw await failure('Директ', listed);
  const listBody = (await listed.json()) as {
    error?: { error_code?: number; error_string?: string; error_detail?: string };
    result?: { Campaigns?: { Id: number; Name: string; State?: string; Status?: string; StatusPayment?: string }[] };
  };
  if (listBody.error) {
    const detail = [listBody.error.error_string, listBody.error.error_detail].filter(Boolean).join(': ').slice(0, 200);
    throw new SourceError('Директ', listBody.error.error_code ?? 'error', detail || 'ошибка запроса');
  }

  const definition = {
    SelectionCriteria: { DateFrom: dates.from, DateTo: dates.to },
    FieldNames: ['Date', 'CampaignId', 'CampaignName', 'Impressions', 'Clicks', 'Cost', 'Conversions'],
    ReportType: 'CAMPAIGN_PERFORMANCE_REPORT',
    DateRangeType: 'CUSTOM_DATE',
    Format: 'TSV',
    IncludeVAT: 'NO',
    IncludeDiscount: 'NO',
  };
  const params = { ...definition, ReportName: reportName(definition) };
  // Ожидание считается по суммам пауз, а не по часам: так же ведёт себя
  // заглушка паузы в проверках.
  let waited = 0;
  let rows: Record<string, string | null>[];
  for (;;) {
    const response = await request(fetchImpl, DIRECT_BASE + 'reports', {
      method: 'POST',
      headers: {
        ...headers,
        processingMode: 'auto',
        returnMoneyInMicros: 'false',
        skipReportHeader: 'true',
        skipReportSummary: 'true',
      },
      body: JSON.stringify({ params }),
    });
    if (response.status === 200) {
      rows = parseTsv(await response.text());
      break;
    }
    if (response.status === 201 || response.status === 202) {
      const retry = Math.max(1, num(response.headers.get('retryIn')) || 5);
      if (waited + retry * 1000 > REPORT_WAIT_MS) throw new ReportPending(retry);
      waited += retry * 1000;
      await sleep(retry * 1000);
      continue;
    }
    throw await failure('Директ', response);
  }

  const totals = new Map<number, { impressions: number; clicks: number; cost: number; conversions: number; name: string }>();
  const byDay = new Map<string, { cost: number; clicks: number }>();
  for (const row of rows) {
    const id = num(row.CampaignId);
    const sum = totals.get(id) ?? { impressions: 0, clicks: 0, cost: 0, conversions: 0, name: row.CampaignName ?? String(id) };
    sum.impressions += num(row.Impressions);
    sum.clicks += num(row.Clicks);
    sum.cost += num(row.Cost);
    sum.conversions += num(row.Conversions);
    totals.set(id, sum);
    if (row.Date !== null && row.Date !== undefined) {
      const dayRow = byDay.get(row.Date) ?? { cost: 0, clicks: 0 };
      dayRow.cost += num(row.Cost);
      dayRow.clicks += num(row.Clicks);
      byDay.set(row.Date, dayRow);
    }
  }

  const known = new Set<number>();
  const campaigns: DirectCampaign[] = (listBody.result?.Campaigns ?? []).map((item) => {
    known.add(item.Id);
    const sum = totals.get(item.Id);
    return {
      id: item.Id,
      name: item.Name,
      state: (['ON', 'OFF', 'SUSPENDED', 'ENDED', 'CONVERTED', 'ARCHIVED'].includes(item.State ?? '') ? item.State : 'UNKNOWN') as CampaignState,
      status: (['ACCEPTED', 'DRAFT', 'MODERATION', 'REJECTED'].includes(item.Status ?? '') ? item.Status : 'UNKNOWN') as CampaignModeration,
      paymentAllowed: item.StatusPayment === 'ALLOWED',
      impressions: sum?.impressions ?? 0,
      clicks: sum?.clicks ?? 0,
      cost: sum?.cost ?? 0,
      conversions: sum?.conversions ?? 0,
    };
  });
  // Кампания с расходом за период, уже ушедшая в архив, в список не попала —
  // её расход всё равно входит в итог.
  for (const [id, sum] of totals) {
    if (known.has(id)) continue;
    campaigns.push({
      id,
      name: sum.name,
      state: 'ARCHIVED',
      status: 'UNKNOWN',
      paymentAllowed: false,
      impressions: sum.impressions,
      clicks: sum.clicks,
      cost: sum.cost,
      conversions: sum.conversions,
    });
  }
  campaigns.sort((a, b) => b.cost - a.cost || a.name.localeCompare(b.name, 'ru'));

  // Дни без строк отчёта (показов не было) — нулями, чтобы ряд был сплошным.
  const days: DirectDay[] = [];
  for (let time = Date.parse(`${dates.from}T00:00:00Z`); time <= Date.parse(`${dates.to}T00:00:00Z`); time += DAY) {
    const date = new Date(time).toISOString().slice(0, 10);
    const dayRow = byDay.get(date);
    days.push({ date, cost: dayRow?.cost ?? 0, clicks: dayRow?.clicks ?? 0 });
  }
  return { campaigns, days };
}

/* ─── Метрика ────────────────────────────────────────────────────────── */

export interface MetrikaRow {
  readonly name: string;
  readonly visits: number;
  readonly users: number;
  /** Достижения целей по ключу; `null` — цель в счётчике не заведена. */
  readonly goals: Readonly<Record<GoalKey, number | null>>;
}

export interface MetrikaData {
  readonly total: MetrikaRow;
  readonly sources: readonly MetrikaRow[];
  /** Страницы входа визитов с рекламы. */
  readonly landings: readonly MetrikaRow[];
  /** Цели, которых нет в счётчике: их надо завести (инструкция владельцу). */
  readonly missingGoals: readonly GoalKey[];
}

/**
 * Номера целей счётчика по идентификаторам JavaScript-событий. Цель типа
 * «JavaScript-событие» в API управления — `type: "action"`, идентификатор —
 * в условии `url`.
 */
export function goalIds(body: unknown): Partial<Record<GoalKey, number>> {
  const out: Partial<Record<GoalKey, number>> = {};
  const goals = (body as { goals?: { id?: number; type?: string; conditions?: { url?: string }[] }[] } | null)?.goals ?? [];
  const wanted = new Set<string>(GOALS.map((goal) => goal.key));
  for (const goal of goals) {
    if (goal.type !== 'action' || typeof goal.id !== 'number') continue;
    for (const condition of goal.conditions ?? []) {
      const key = condition.url?.trim();
      if (key !== undefined && wanted.has(key) && out[key as GoalKey] === undefined) out[key as GoalKey] = goal.id;
    }
  }
  return out;
}

export async function readMetrika(
  config: NonNullable<YandexConfig['metrika']>,
  dates: { from: string; to: string },
  { fetchImpl = globalThis.fetch }: { fetchImpl?: Fetch } = {},
): Promise<MetrikaData> {
  const headers = { Authorization: `OAuth ${config.token}` };
  const goalsResponse = await request(fetchImpl, `${METRIKA_MANAGEMENT}${config.counterId}/goals`, { headers });
  if (!goalsResponse.ok) throw await failure('Метрика', goalsResponse);
  const ids = goalIds(await goalsResponse.json());
  const present = GOALS.filter((goal) => ids[goal.key] !== undefined);
  const metrics = ['ym:s:visits', 'ym:s:users', ...present.map((goal) => `ym:s:goal${ids[goal.key]}reaches`)];

  const table = async (dimension: string, filters: string | null): Promise<{ rows: MetrikaRow[]; total: MetrikaRow }> => {
    const query = new URLSearchParams({
      ids: config.counterId,
      metrics: metrics.join(','),
      dimensions: dimension,
      date1: dates.from,
      date2: dates.to,
      accuracy: 'full',
      lang: 'ru',
      limit: '50',
      sort: '-ym:s:visits',
    });
    if (filters !== null) query.set('filters', filters);
    const response = await request(fetchImpl, `${METRIKA_STAT}?${query}`, { headers });
    if (!response.ok) throw await failure('Метрика', response);
    const body = (await response.json()) as {
      data?: { dimensions?: { name?: string | null }[]; metrics?: number[] }[];
      totals?: number[];
    };
    const toRow = (name: string, values: readonly number[] | undefined): MetrikaRow => {
      const goals = Object.fromEntries(GOALS.map((goal) => [goal.key, null])) as Record<GoalKey, number | null>;
      present.forEach((goal, i) => {
        goals[goal.key] = Math.round(values?.[2 + i] ?? 0);
      });
      return { name, visits: Math.round(values?.[0] ?? 0), users: Math.round(values?.[1] ?? 0), goals };
    };
    return {
      rows: (body.data ?? []).map((row) => toRow(row.dimensions?.[0]?.name ?? '—', row.metrics)),
      total: toRow('Всего', body.totals),
    };
  };

  const bySource = await table('ym:s:lastTrafficSource', null);
  const byLanding = await table('ym:s:startURLPath', "ym:s:lastTrafficSource=='ad'");
  return {
    total: bySource.total,
    sources: bySource.rows,
    landings: byLanding.rows.slice(0, 10),
    missingGoals: GOALS.filter((goal) => ids[goal.key] === undefined).map((goal) => goal.key),
  };
}

/* ─── Сборка для экрана ──────────────────────────────────────────────── */

export type SourceResult<T> =
  | { readonly state: 'off' }
  | { readonly state: 'ok'; readonly data: T; readonly at: Date }
  | { readonly state: 'pending'; readonly retryIn: number }
  | { readonly state: 'error'; readonly message: string };

export interface LiveAds {
  readonly period: Period;
  readonly dates: { readonly from: string; readonly to: string };
  readonly direct: SourceResult<DirectData>;
  readonly metrika: SourceResult<MetrikaData>;
}

const cache = new Map<string, { until: number; value: SourceResult<unknown> }>();

/** Сброс памяти ответов — для проверок. */
export function forgetLiveAds(): void {
  cache.clear();
}

async function cached<T>(key: string, now: Date, load: () => Promise<T>): Promise<SourceResult<T>> {
  const hit = cache.get(key);
  if (hit !== undefined && hit.until > now.getTime()) return hit.value as SourceResult<T>;
  let value: SourceResult<T>;
  try {
    value = { state: 'ok', data: await load(), at: now };
  } catch (error) {
    if (error instanceof ReportPending) return { state: 'pending', retryIn: error.retryIn };
    const message =
      error instanceof SourceError
        ? error.message
        : error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
          ? `${key.startsWith('direct') ? 'Директ' : 'Метрика'}: нет ответа за ${TIMEOUT_MS / 1000} с — повторите позже`
          : `${key.startsWith('direct') ? 'Директ' : 'Метрика'}: запрос не выполнен — сеть или адрес API недоступны`;
    // Сбой помнится минуту, не пятнадцать: исправленный токен виден сразу.
    value = { state: 'error', message };
    cache.set(key, { until: now.getTime() + 60_000, value });
    return value;
  }
  cache.set(key, { until: now.getTime() + CACHE_MS, value });
  return value;
}

/**
 * Показатели за период — оба источника параллельно. Ключ памяти включает
 * отпечаток токена: смена токена в окружении не отдаёт старый ответ.
 */
export async function liveAds(
  now: Date,
  period: Period,
  {
    config = yandexConfig(),
    fetchImpl = globalThis.fetch,
    sleep,
  }: { config?: YandexConfig; fetchImpl?: Fetch; sleep?: Sleep } = {},
): Promise<LiveAds> {
  const dates = periodDates(now, period);
  const print = (token: string) => crypto.createHash('sha1').update(token).digest('hex').slice(0, 8);
  const direct = config.direct;
  const metrika = config.metrika;
  const [directResult, metrikaResult] = await Promise.all([
    direct === null
      ? Promise.resolve<SourceResult<DirectData>>({ state: 'off' })
      : cached(`direct:${print(direct.token)}:${direct.clientLogin ?? ''}:${dates.from}:${dates.to}`, now, () =>
          readDirect(direct, dates, { fetchImpl, ...(sleep ? { sleep } : {}) }),
        ),
    metrika === null
      ? Promise.resolve<SourceResult<MetrikaData>>({ state: 'off' })
      : cached(`metrika:${print(metrika.token)}:${metrika.counterId}:${dates.from}:${dates.to}`, now, () =>
          readMetrika(metrika, dates, { fetchImpl }),
        ),
  ]);
  return { period, dates, direct: directResult, metrika: metrikaResult };
}
