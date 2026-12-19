import type { Metadata } from 'next';
import {
  BarChart,
  DonutChart,
  Legend,
  compactMoney,
  compactNumber,
  seriesColor,
} from '../../../../components/cabinet/Charts';
import { Card, Chip, Empty, Heading, Mono, TableScroll, Text, plural } from '../../../../components/cabinet/ui';
import { byMonth, collectionPercent, conclusions, overview, products, verdict } from '../../../../lib/cabinet/analytics/metrics';
import { formatAmount, formatRounded } from '../../../../lib/cabinet/money';
import { ChartCard, Frame, Tile, Tiles, analyticsScreen, cell, head, num } from './shared';
import { now as clockNow } from '../../../../lib/cabinet/clock';
import { analyticsSince } from '../../../../lib/cabinet/practice-settings';
import { leadConversion, leadResponse, leadRows, leadsByMonth, leadsBySource } from '../../../../lib/cabinet/analytics/leads';
import { RESPONSE_NEXT, responseConclusion, workTime } from '../../../../lib/cabinet/analytics/response';
import { leadSourceLabel } from '../../../../lib/cabinet/lead-labels';
import { MONTHS_SHORT } from '../../../../lib/cabinet/analytics/metrics';

export const metadata: Metadata = { title: 'Аналитика' };

export const dynamic = 'force-dynamic';

/**
 * Уверенность вывода: слово и цвет полосы. Слово обязательно — смысл не
 * держится на одном цвете (правило Р-165, решение Р-194).
 */
const CONFIDENCE = {
  sure: { label: 'подтверждено числами', edge: 'var(--pd-accent)' },
  likely: { label: 'вероятно', edge: 'var(--pd-accent-edge)' },
  risky: { label: 'под вопросом', edge: 'var(--pd-border)' },
} as const;

/**
 * Доля типа в сумме договоров. Целые проценты, без ложной точности; доля
 * меньше процента пишется словами — «0 %» читалось бы как «ничего», хотя
 * сумма у такой позиции есть и стоит рядом.
 */
function donutShare(value: number, total: number): string {
  if (total <= 0 || value <= 0) return '—';
  const percent = (value / total) * 100;
  return percent < 1 ? 'менее 1 %' : `${Math.round(percent)} %`;
}

export default async function AnalyticsOverview() {
  const { actor, rows } = await analyticsScreen();
  const now = clockNow();

  const total = overview(rows);
  const months = byMonth(rows, now);
  // Работа без даты начала в ряд по месяцам не входит, а в плитку
  // «Законтрактовано» — входит: подпись и «Числа» называют её отдельно, и
  // строки таблицы складываются в плитку (решения Р-257, Р-696).
  const undated = rows.filter((row) => row.startedOn === null);
  const undatedCost = undated.reduce((acc, row) => acc + row.cost, 0n);
  const productRows = products(rows);
  // Сезонная норма — от даты начала учёта практики (РК-16, Р-349; ОР-6).
  const since = await analyticsSince();
  // Заявки: по месяцам, по страницам сайта и конверсия «заявка → заказ»;
  // спам и отзывы не входят (требование РК-18, решение Р-351).
  const leads = await leadRows(actor);
  // Скорость первого ответа за 90 дней — медиана в рабочих часах и вывод,
  // когда она дольше цели (п. 2.8 задания, решение Р-766).
  const speed = await leadResponse(actor, now, leads);
  const speedAdvice = responseConclusion(speed);
  const extra = speedAdvice === null ? [] : [speedAdvice];
  const outputs = conclusions(rows, now, since, extra);
  const digest = verdict(rows, now, since, extra);
  const leadMonths = leadsByMonth(leads, now);
  const leadSources = leadsBySource(leads);
  const conversion = leadConversion(leads);

  const period =
    total.period.from === null
      ? '—'
      : `${total.period.from.toLocaleDateString('ru-RU')} — ${total.period.to!.toLocaleDateString('ru-RU')}`;

  return (
    <Frame
      actor={actor}
      current="/cabinet/manage/analytics"
      title="Аналитика"
      lead="Величины считаются по данным системы: ни одна не введена вручную."
    >
      {rows.length === 0 ? (
        <Empty title="Считать нечего">
          В системе нет ни одной работы. Аналитика появится после переноса истории или первой
          одобренной заявки.
        </Empty>
      ) : (
        <>
          {/* Итог первой строкой: заказчик просил подавать аналитику ёмко и
              концентрированно — открыл и понял, как дела, не читая плиток.
              Отдельного экрана под это не заводится, чтобы не держать
              четвёртую копию одних и тех же чисел (решение Р-202). */}
          {digest === null ? null : (
            <Card style={{ marginBottom: 20 }}>
              <Heading level={2} size={3} style={{ marginBottom: 8 }}>
                Итог
              </Heading>
              <Text size={15}>{digest.state}</Text>
              {digest.risk === null ? null : (
                <Text size={15} style={{ marginTop: 8 }}>
                  <strong style={{ fontWeight: 600 }}>Под угрозой: </strong>
                  {digest.risk}
                </Text>
              )}
              {digest.first === null ? null : (
                <Text size={15} style={{ marginTop: 8 }}>
                  <strong style={{ fontWeight: 600 }}>Первым делом: </strong>
                  {digest.first}
                </Text>
              )}
            </Card>
          )}

          <Tiles>
            <Tile label="Законтрактовано" value={formatAmount(total.contracted)} note={`${total.projects} ${plural(total.projects, 'работа', 'работы', 'работ')}, период ${period}`} />
            {/* Без завершённых работ доли нет: «0 %» читалось как «ничего не
                собрано» (решение Р-257). */}
            <Tile
              label="Получено"
              value={formatAmount(total.received)}
              note={total.collection === null ? 'нет завершённых работ с договором' : `собрано ${collectionPercent(total.collection)} по завершённым`}
            />
            {/* Отменённые не входят: их неоплаченное — потеря, а не долг
                (решение Р-257). */}
            {/* Та же величина, что «К получению» на «Сводке» и в «Деньгах», —
                и то же имя: «задолженность» читалась как просроченный долг
                (Р-257; решение Р-752). */}
            <Tile label="К получению" value={formatAmount(total.outstanding)} note="остаток по каждой работе, кроме отменённых" />
            <Tile label="Средний чек" value={formatRounded(total.averageCheck)} note={`клиентов ${total.clients}`} />
          </Tiles>

          <Heading level={2} style={{ marginBottom: 4 }}>
            Выводы и что делать
          </Heading>
          <Text muted size={14} style={{ marginBottom: 14 }}>
            Каждый вывод несёт действие, срок и — где величина считается честно — оценку
            эффекта. Уверенность: «подтверждено числами» — прямой счёт по своим данным,
            «вероятно» — спрос проверен, но повторение не гарантировано, «под вопросом» —
            решение спорное, зато потенциал наибольший. Когда продвигать каждый тип сопровождения — в{' '}
            {/* Календарь продвижения (требование РК-16, решение Р-349). */}
            <a className="cab-mark" href="/cabinet/manage/recommendations/calendar">
              «Календаре продвижения»
            </a>
            .
          </Text>
          {/* Не больше двух плашек в ряду (решение Р-189). */}
          <div
            className="cab-pairs"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(440px,100%),1fr))',
              gap: 16,
              marginBottom: 28,
            }}
          >
            {outputs.length === 0 ? (
              <Card>
                <Text muted>Данных пока мало: выводы появятся, когда наберётся история.</Text>
              </Card>
            ) : (
              outputs.map((item) => (
                <Card
                  key={item.title}
                  style={{
                    // Полоса слева называет уверенность цветом, а подпись
                    // ниже — словом: смысл не держится на цвете (Р-165).
                    borderLeft: `3px solid ${CONFIDENCE[item.confidence].edge}`,
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <Mono>{item.area}</Mono>
                  <Heading level={3} style={{ margin: '8px 0 6px' }}>
                    {item.title}
                  </Heading>
                  <Text muted size={14}>
                    {item.text}
                  </Text>
                  <Text size={14} style={{ marginTop: 10 }}>
                    <strong style={{ fontWeight: 600 }}>Что делать: </strong>
                    {item.action}
                  </Text>
                  {/* Экран, где действие делается, — одним нажатием
                      (решение Р-751). */}
                  <Text size={14} style={{ marginTop: 8 }}>
                    <a className="cab-mark" href={item.next.href}>
                      {item.next.label}
                    </a>
                  </Text>
                  <div style={{ marginTop: 'auto' }} />
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 10,
                      marginTop: 14,
                      paddingTop: 12,
                      borderTop: '1px solid var(--pd-divider)',
                    }}
                  >
                    <Chip tone={item.confidence === 'sure' ? 'accent' : undefined}>
                      {CONFIDENCE[item.confidence].label}
                    </Chip>
                    <Chip>срок: {item.term}</Chip>
                    {item.effect === null ? null : (
                      <Chip>оценка: {formatRounded(item.effect)}</Chip>
                    )}
                  </div>
                </Card>
              ))
            )}
          </div>

          <ChartCard
            title="Законтрактовано по месяцам"
            note={`По месяцу начала работы, до текущего месяца включительно. Месяц без заказов показан нулём, а не пропуском: разрыв читался бы как отсутствие данных.${
              undated.length === 0
                ? ''
                : ` Работ без даты начала: ${undated.length} на ${formatAmount(undatedCost)} — в ряд не входят.`
            }`}
            numbers={
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={head} scope="col">Месяц</th>
                    <th style={{ ...head, textAlign: 'right' }} scope="col">Заказов</th>
                    <th style={{ ...head, textAlign: 'right' }} scope="col">Законтрактовано</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((month) => (
                    <tr key={month.label}>
                      <td style={cell}>{month.label}</td>
                      <td style={num}>{month.orders}</td>
                      <td style={num}>{formatAmount(month.contracted)}</td>
                    </tr>
                  ))}
                  {undated.length === 0 ? null : (
                    <tr>
                      <td style={cell}>Без даты начала</td>
                      <td style={num}>{undated.length}</td>
                      <td style={num}>{formatAmount(undatedCost)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            }
          >
            {/* Величина выражена тысячами рублей, и единица стоит в шкале:
                подпись «570» вместо «570 тыс» втрое короче, и подписанными
                оказываются все столбцы, а не каждый третий (решение Р-175). */}
            <BarChart
              title="Законтрактовано по месяцам"
              latest
              width={1000}
              unit="тыс ₽"
              data={months.map((month) => ({
                label: month.label,
                value: Number(month.contracted) / 100_000,
              }))}
              format={(value) => compactNumber(value, 0)}
            />
          </ChartCard>

          <ChartCard
            title="Заявки"
            note={`Заявки с сайта и из кабинета без спама и отзывов, по месяцу поступления, двенадцать месяцев по текущий. Стали заказом ${conversion.converted} из ${conversion.leads}${conversion.conversion === null ? '' : ` — ${Math.round(conversion.conversion * 100)} %`}: заявка, развёрнутая в работу.`}
            numbers={
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={head} scope="col">Месяц</th>
                    <th style={{ ...head, textAlign: 'right' }} scope="col">Заявок</th>
                    <th style={{ ...head, textAlign: 'right' }} scope="col">Стали заказом</th>
                  </tr>
                </thead>
                <tbody>
                  {leadMonths.map((month) => (
                    <tr key={month.key}>
                      <td style={cell}>{`${MONTHS_SHORT[month.month - 1]} ${month.year}`}</td>
                      <td style={num}>{month.leads}</td>
                      <td style={num}>{month.converted}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
          >
            {leads.length === 0 ? (
              <Text muted>Заявок пока нет.</Text>
            ) : (
              <>
                <BarChart
                  title="Заявки по месяцам"
                  latest
                  width={1000}
                  unit="заявок"
                  data={leadMonths.map((month) => ({
                    label: `${MONTHS_SHORT[month.month - 1]} ${String(month.year).slice(2)}`,
                    value: month.leads,
                  }))}
                  format={(value) => String(Math.round(value))}
                  integer
                />
                {/* Откуда приходят заказы: страница сайта и конверсия (РК-18). */}
                <div style={{ marginTop: 16 }}>
                <TableScroll label="Заявки по страницам сайта">
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 460 }}>
                  <caption style={{ ...cell, textAlign: 'left', color: 'var(--pd-ink-secondary)' }}>
                    По страницам сайта
                  </caption>
                  <thead>
                    <tr>
                      <th style={head} scope="col">Страница</th>
                      <th style={{ ...head, textAlign: 'right' }} scope="col">Заявок</th>
                      <th style={{ ...head, textAlign: 'right' }} scope="col">Стали заказом</th>
                      <th style={{ ...head, textAlign: 'right' }} scope="col">Конверсия</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leadSources.map((source) => (
                      <tr key={source.source}>
                        <td style={cell}>{leadSourceLabel(source.source)}</td>
                        <td style={num}>{source.leads}</td>
                        <td style={num}>{source.converted}</td>
                        <td style={num}>{source.conversion === null ? '—' : `${Math.round(source.conversion * 100)} %`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </TableScroll>
                </div>
              </>
            )}
          </ChartCard>

          {/* Скорость ответа: медиана за 90 дней в рабочих часах (п. 2.8
              задания, решение Р-766). Отрезки «одобрение → созвон»,
              «созвон → Задание» и «Задание → согласование» встанут сюда
              строками, когда в кабинете появятся созвон и Задание. */}
          <Card style={{ marginBottom: 28 }}>
            <Heading level={2} style={{ marginBottom: 12 }}>
              Скорость ответа
            </Heading>
            <TableScroll label="Скорость ответа">
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
                <thead>
                  <tr>
                    <th style={head} scope="col">Отрезок</th>
                    <th style={{ ...head, textAlign: 'right' }} scope="col">Медиана</th>
                    <th style={{ ...head, textAlign: 'right' }} scope="col">Цель</th>
                    <th style={{ ...head, textAlign: 'right' }} scope="col">Не дольше цели</th>
                    <th style={{ ...head, textAlign: 'right' }} scope="col">Ждут ответа</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {/* Стрелка-символ в подписи не ставится (Р-165): отрезок — словами. */}
                    <td style={cell}>От заявки до первого ответа</td>
                    <td style={num}>{speed.medianMinutes === null ? '—' : workTime(speed.medianMinutes)}</td>
                    <td style={num}>{`${speed.targetHours} ч`}</td>
                    <td style={num}>{speed.answered === 0 ? '—' : `${speed.withinTarget} из ${speed.answered}`}</td>
                    <td style={num}>{speed.waiting}</td>
                  </tr>
                </tbody>
              </table>
            </TableScroll>
            <Text muted size={13} style={{ marginTop: 12 }}>
              {`Медиана рабочего времени — 10:00–19:00 МСК по производственному календарю — по заявкам за 90 дней без спама и отзывов${
                speed.answered === 0 ? '; ответов на заявки за это время нет' : `: ${speed.answered} ${plural(speed.answered, 'ответ', 'ответа', 'ответов')}`
              }. Первый ответ — первая смена состояния заявки из «Новой». Цель — внутренняя, из «Справочников»; заявителю обещан ответ в течение рабочего дня.`}
            </Text>
            <Text size={14} style={{ marginTop: 8 }}>
              <a className="cab-mark" href={RESPONSE_NEXT.href}>
                {RESPONSE_NEXT.label}
              </a>
            </Text>
          </Card>

          <ChartCard title="Структура по типам сопровождения" note="Доля в сумме договоров.">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32, alignItems: 'center' }}>
              <div style={{ width: 260, flex: '0 0 auto' }}>
                <DonutChart
                  title="Структура по типам сопровождения"
                  center={compactMoney(total.contracted)}
                  centerLabel="всего"
                  segments={productRows.map((product, index) => ({
                    label: product.typeName,
                    value: Number(product.total),
                    color: seriesColor(index),
                  }))}
                />
              </div>
              <div style={{ flex: '1 1 300px', minWidth: 0 }}>
                <Legend
                  column
                  items={productRows.map((product, index) => ({
                    label: product.typeName,
                    color: seriesColor(index),
                    value: formatAmount(product.total),
                    share: donutShare(Number(product.total), Number(total.contracted)),
                  }))}
                />
              </div>
            </div>
          </ChartCard>
        </>
      )}
    </Frame>
  );
}
