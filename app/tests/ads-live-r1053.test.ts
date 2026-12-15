/**
 * Показатели Директа и Метрики во вкладке «Данные Яндекса» раздела
 * «Реклама» (решение Р-1053). Сеть не трогается: запросы идут в заглушку.
 *
 * - Без токена источник не опрашивается, экран показывает порядок
 *   подключения.
 * - Директ: состояния кампаний из `campaigns.get`, отчёт по дням сводится
 *   по кампаниям; отчёт в очереди — «готовится», а не ожидание минутами.
 * - Метрика: номера целей находятся по идентификаторам событий; цели, не
 *   заведённые в счётчике, называются.
 * - Ошибки — словами, без токена; ответы держатся в памяти 15 минут.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, it } from 'node:test';

import {
  GOALS,
  campaignStateLabel,
  forgetLiveAds,
  goalIds,
  liveAds,
  parseTsv,
  periodDates,
  readDirect,
  readMetrika,
  reportName,
  yandexConfig,
  type YandexConfig,
} from '../src/lib/cabinet/ads/yandex.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

/** 12.12.2026, 19:40 по Москве. */
const NOW = new Date('2026-12-12T16:40:00Z');
const DIRECT_TOKEN = 'y0_direct-secret-token';
const METRIKA_TOKEN = 'y0_metrika-secret-token';
const CONFIG: YandexConfig = {
  direct: { token: DIRECT_TOKEN, clientLogin: null },
  metrika: { token: METRIKA_TOKEN, counterId: '114837985' },
};

type Call = { url: string; init: RequestInit };

function stub(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetchImpl = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init);
  }) as typeof globalThis.fetch;
  return { calls, fetchImpl };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const CAMPAIGNS = {
  result: {
    Campaigns: [
      { Id: 101, Name: 'PD_STU_SRCH_MSK-SPB_C_v1', State: 'ON', Status: 'ACCEPTED', StatusPayment: 'ALLOWED' },
      { Id: 102, Name: 'PD_PG_SRCH_MSK-SPB_AB_v1', State: 'OFF', Status: 'MODERATION', StatusPayment: 'DISALLOWED' },
    ],
  },
};

const REPORT = [
  'Date\tCampaignId\tCampaignName\tImpressions\tClicks\tCost\tConversions',
  '2026-12-10\t101\tPD_STU_SRCH_MSK-SPB_C_v1\t400\t12\t310.50\t1',
  '2026-12-12\t101\tPD_STU_SRCH_MSK-SPB_C_v1\t600\t18\t489.50\t--',
  '2026-12-11\t99\tСтарая кампания\t100\t2\t50\t0',
  '',
].join('\n');

function directHandler(reportResponse: () => Response) {
  return (url: string) => {
    if (url.endsWith('/campaigns')) return json(CAMPAIGNS);
    if (url.endsWith('/reports')) return reportResponse();
    throw new Error(`неожиданный адрес ${url}`);
  };
}

const GOALS_BODY = {
  goals: [
    { id: 5001, name: 'Заявка', type: 'action', conditions: [{ type: 'exact', url: 'lead' }] },
    { id: 5002, name: 'Окно вопросов', type: 'action', conditions: [{ type: 'exact', url: 'question_open' }] },
    { id: 5003, name: 'Телефон', type: 'action', conditions: [{ type: 'exact', url: 'contact_phone' }] },
    { id: 7000, name: 'Посещение контактов', type: 'url', conditions: [{ type: 'contain', url: 'request_open' }] },
  ],
};

function metrikaHandler(url: string) {
  if (url.includes('/management/v1/counter/114837985/goals')) return json(GOALS_BODY);
  if (url.startsWith('https://api-metrika.yandex.net/stat/v1/data?')) {
    const query = new URL(url).searchParams;
    if (query.get('dimensions') === 'ym:s:lastTrafficSource') {
      return json({
        data: [
          { dimensions: [{ name: 'Переходы по рекламе' }], metrics: [120, 100, 3, 9, 4] },
          { dimensions: [{ name: 'Переходы из поисковых систем' }], metrics: [80, 70, 1, 2, 1] },
        ],
        totals: [200, 170, 4, 11, 5],
      });
    }
    return json({ data: [{ dimensions: [{ name: '/students' }], metrics: [90, 80, 2, 7, 3] }], totals: [90, 80, 2, 7, 3] });
  }
  throw new Error(`неожиданный адрес ${url}`);
}

beforeEach(() => forgetLiveAds());

describe('настройки и период (Р-1053)', () => {
  it('без токенов оба источника выключены; номер счётчика — свой или сайта', () => {
    assert.deepEqual(yandexConfig({}), { direct: null, metrika: null });
    assert.deepEqual(yandexConfig({ YANDEX_METRIKA_TOKEN: 't', NEXT_PUBLIC_METRIKA_ID: '114837985' }).metrika, {
      token: 't',
      counterId: '114837985',
    });
    assert.equal(
      yandexConfig({ YANDEX_METRIKA_TOKEN: 't', NEXT_PUBLIC_METRIKA_ID: '1', YANDEX_METRIKA_COUNTER_ID: '2' }).metrika?.counterId,
      '2',
    );
    assert.equal(yandexConfig({ YANDEX_METRIKA_TOKEN: 't', YANDEX_METRIKA_COUNTER_ID: 'abc' }).metrika, null);
    assert.deepEqual(yandexConfig({ YANDEX_DIRECT_TOKEN: ' d ', YANDEX_DIRECT_CLIENT_LOGIN: '' }).direct, {
      token: 'd',
      clientLogin: null,
    });
  });

  it('период — по московскому дню, обе даты включительно', () => {
    assert.deepEqual(periodDates(NOW, 7), { from: '2026-12-06', to: '2026-12-12' });
    assert.deepEqual(periodDates(new Date('2026-12-12T21:30:00Z'), 7), { from: '2026-12-07', to: '2026-12-13' });
    assert.deepEqual(periodDates(NOW, 28), { from: '2026-11-15', to: '2026-12-12' });
  });

  it('без токенов в сеть не ходит ни один запрос', async () => {
    const { calls, fetchImpl } = stub(() => json({}));
    const live = await liveAds(NOW, 7, { config: { direct: null, metrika: null }, fetchImpl });
    assert.equal(calls.length, 0);
    assert.deepEqual([live.direct.state, live.metrika.state], ['off', 'off']);
  });
});

describe('Директ (Р-1053)', () => {
  it('отчёт сводится по кампаниям и дням; архивная кампания с расходом входит в итог', async () => {
    const { calls, fetchImpl } = stub(directHandler(() => new Response(REPORT, { status: 200 })));
    const data = await readDirect(CONFIG.direct!, { from: '2026-12-10', to: '2026-12-12' }, { fetchImpl });
    assert.deepEqual(
      data.campaigns.map((row) => [row.id, row.impressions, row.clicks, row.cost, row.conversions, row.state]),
      [
        [101, 1000, 30, 800, 1, 'ON'],
        [99, 100, 2, 50, 0, 'ARCHIVED'],
        [102, 0, 0, 0, 0, 'OFF'],
      ],
    );
    assert.deepEqual(
      data.days.map((row) => [row.date, row.cost]),
      [
        ['2026-12-10', 310.5],
        ['2026-12-11', 50],
        ['2026-12-12', 489.5],
      ],
    );
    const [list, report] = calls;
    assert.equal(list.url, 'https://api.direct.yandex.com/json/v501/campaigns');
    assert.equal(report.url, 'https://api.direct.yandex.com/json/v501/reports');
    const headers = report.init.headers as Record<string, string>;
    assert.equal(headers.Authorization, `Bearer ${DIRECT_TOKEN}`);
    assert.equal(headers.returnMoneyInMicros, 'false');
    assert.equal(headers['Client-Login'], undefined);
    const params = JSON.parse(String(report.init.body)).params;
    assert.equal(params.ReportType, 'CAMPAIGN_PERFORMANCE_REPORT');
    assert.equal(params.IncludeVAT, 'NO');
    assert.deepEqual(params.SelectionCriteria, { DateFrom: '2026-12-10', DateTo: '2026-12-12' });
    const { ReportName, ...definition } = params;
    assert.equal(ReportName, reportName(definition));
    // Запросы только читают: ни одного метода, кроме get и отчёта.
    assert.equal(JSON.parse(String(list.init.body)).method, 'get');
  });

  it('отчёт в очереди: короткое ожидание, затем «готовится»', async () => {
    let asked = 0;
    const waits: number[] = [];
    const { fetchImpl } = stub(
      directHandler(() => {
        asked += 1;
        return new Response('', { status: 201, headers: { retryIn: '3' } });
      }),
    );
    const live = await liveAds(NOW, 7, {
      config: { direct: CONFIG.direct, metrika: null },
      fetchImpl,
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    assert.equal(live.direct.state, 'pending');
    assert.equal(live.direct.state === 'pending' ? live.direct.retryIn : 0, 3);
    assert.ok(asked >= 1 && asked <= 3, `запросов отчёта: ${asked}`);
    assert.ok(waits.every((ms) => ms === 3000));
  });

  it('отказ токена — словами, без токена в тексте; сбой помнится минуту', async () => {
    const { calls, fetchImpl } = stub(() => json({ error: { error_code: 53, error_string: 'Authorization error' } }, 401));
    const config = { direct: CONFIG.direct, metrika: null };
    const first = await liveAds(NOW, 7, { config, fetchImpl });
    assert.equal(first.direct.state, 'error');
    const message = first.direct.state === 'error' ? first.direct.message : '';
    assert.match(message, /^Директ: токен не принят/u);
    assert.ok(!message.includes(DIRECT_TOKEN));
    await liveAds(new Date(NOW.getTime() + 30_000), 7, { config, fetchImpl });
    assert.equal(calls.length, 1, 'в пределах минуты повторного запроса нет');
    await liveAds(new Date(NOW.getTime() + 61_000), 7, { config, fetchImpl });
    assert.equal(calls.length, 2);
  });

  it('ошибка в теле ответа 200 тоже становится сбоем', async () => {
    const { fetchImpl } = stub(() => json({ error: { error_code: 8800, error_string: 'Объект не найден', error_detail: 'Кампания не найдена' } }));
    const live = await liveAds(NOW, 7, { config: { direct: CONFIG.direct, metrika: null }, fetchImpl });
    assert.equal(live.direct.state === 'error' ? live.direct.message : '', 'Директ: Объект не найден: Кампания не найдена');
  });

  it('состояние кампании словами экрана', () => {
    assert.equal(campaignStateLabel({ state: 'ON', status: 'ACCEPTED', paymentAllowed: true }), 'Идут показы');
    assert.equal(campaignStateLabel({ state: 'ON', status: 'ACCEPTED', paymentAllowed: false }), 'Ждёт оплаты');
    assert.equal(campaignStateLabel({ state: 'OFF', status: 'MODERATION', paymentAllowed: false }), 'На модерации');
    assert.equal(campaignStateLabel({ state: 'OFF', status: 'REJECTED', paymentAllowed: true }), 'Отклонена модерацией');
    assert.equal(campaignStateLabel({ state: 'SUSPENDED', status: 'ACCEPTED', paymentAllowed: true }), 'Остановлена');
  });

  it('разбор TSV: «--» — пусто', () => {
    assert.deepEqual(parseTsv('A\tB\n1\t--\n'), [{ A: '1', B: null }]);
    assert.deepEqual(parseTsv(''), []);
  });
});

describe('Метрика (Р-1053)', () => {
  it('номера целей — по идентификатору JavaScript-события; цель другого типа не берётся', () => {
    assert.deepEqual(goalIds(GOALS_BODY), { lead: 5001, question_open: 5002, contact_phone: 5003 });
    assert.deepEqual(goalIds(null), {});
  });

  it('источники и страницы входа рекламы; незаведённые цели названы', async () => {
    const { calls, fetchImpl } = stub(metrikaHandler);
    const data = await readMetrika(CONFIG.metrika!, { from: '2026-12-06', to: '2026-12-12' }, { fetchImpl });
    assert.equal(data.total.visits, 200);
    assert.deepEqual(data.total.goals, { lead: 4, request_open: null, question_open: 11, contact_phone: 5, contact_telegram: null });
    assert.deepEqual(data.sources.map((row) => row.name), ['Переходы по рекламе', 'Переходы из поисковых систем']);
    assert.deepEqual(data.landings.map((row) => [row.name, row.visits, row.goals.lead]), [['/students', 90, 2]]);
    assert.deepEqual(data.missingGoals, ['request_open', 'contact_telegram']);

    const stat = calls.filter((call) => call.url.includes('/stat/v1/data?')).map((call) => new URL(call.url).searchParams);
    assert.equal(stat.length, 2);
    for (const query of stat) {
      assert.equal(query.get('ids'), '114837985');
      assert.equal(query.get('metrics'), 'ym:s:visits,ym:s:users,ym:s:goal5001reaches,ym:s:goal5002reaches,ym:s:goal5003reaches');
      assert.equal(query.get('date1'), '2026-12-06');
      assert.equal(query.get('date2'), '2026-12-12');
    }
    assert.equal(stat[1].get('filters'), "ym:s:lastTrafficSource=='ad'");
    for (const call of calls) {
      assert.equal((call.init.headers as Record<string, string>).Authorization, `OAuth ${METRIKA_TOKEN}`);
      assert.ok(!call.url.includes(METRIKA_TOKEN), 'токен — только в заголовке');
    }
  });

  it('ответ держится 15 минут: повторный показ экрана не ходит в сеть', async () => {
    const { calls, fetchImpl } = stub(metrikaHandler);
    const config = { direct: null, metrika: CONFIG.metrika };
    const first = await liveAds(NOW, 7, { config, fetchImpl });
    assert.equal(first.metrika.state, 'ok');
    const made = calls.length;
    await liveAds(new Date(NOW.getTime() + 14 * 60_000), 7, { config, fetchImpl });
    assert.equal(calls.length, made);
    await liveAds(new Date(NOW.getTime() + 16 * 60_000), 7, { config, fetchImpl });
    assert.equal(calls.length, made * 2);
  });

  it('нет ответа — «нет ответа за 10 с», без подробностей запроса', async () => {
    const { fetchImpl } = stub(() => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    });
    const live = await liveAds(NOW, 7, { config: { direct: null, metrika: CONFIG.metrika }, fetchImpl });
    assert.equal(live.metrika.state === 'error' ? live.metrika.message : '', 'Метрика: нет ответа за 10 с — повторите позже');
  });
});

describe('экран и выкат (Р-1053)', () => {
  const page = read('app', 'src', 'app', 'cabinet', 'manage', 'ads', 'page.tsx');
  const compose = read('deploy', 'docker-compose.yml');

  it('вкладка «Данные Яндекса» — вторая; период 7 или 28 дней', () => {
    assert.match(page, /\{ key: 'summary', label: 'Сводка' \},\s+\{ key: 'live', label: 'Данные Яндекса' \},/u);
    assert.match(page, /const period: Period = flags\.days === '28' \? 28 : 7;/u);
    assert.deepEqual(GOALS.map((goal) => goal.key), ['lead', 'request_open', 'question_open', 'contact_phone', 'contact_telegram']);
  });

  it('без токена — порядок подключения; токен в разметку не попадает', () => {
    assert.match(page, /Подключение показателей/u);
    assert.match(page, /YANDEX_METRIKA_TOKEN и YANDEX_DIRECT_TOKEN/u);
    assert.match(page, /marketing\/launch\/10-цели-и-показатели-в-кабинете\.md и docs\/DEPLOY\.md, раздел 6\.3/u);
    assert.doesNotMatch(page, /config\.direct\.token|\.token\}/u);
  });

  it('токены передаются приложению из deploy/.env; пусто — источник выключен', () => {
    for (const name of ['YANDEX_DIRECT_TOKEN', 'YANDEX_DIRECT_CLIENT_LOGIN', 'YANDEX_METRIKA_TOKEN', 'YANDEX_METRIKA_COUNTER_ID']) {
      assert.match(compose, new RegExp(`^ {6}${name}: \\$\\{${name}:-\\}$`, 'mu'), name);
    }
  });
});
