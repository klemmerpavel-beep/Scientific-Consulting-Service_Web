/**
 * Графики кабинета. Разметка собирается элементами React; вся геометрия —
 * в `lib/cabinet/charts.ts` и проверяется отдельно от разметки.
 *
 * Каждый график — картинка с текстовым описанием (`role="img"` и
 * `aria-label`), а под ним на экранах стоит таблица с теми же числами:
 * график показывает форму, а читают — таблицу. Ни один вывод не существует
 * только в виде картинки.
 */

import { Fragment } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import {
  axisPad,
  categoryLabels,
  compactMoney,
  compactNumber,
  donutArc,
  integerScale,
  niceCeil,
  rankShare,
  seriesColor,
  seriesInkDark,
  smoothPath,
  ticks,
  topRoundedBar,
} from '../../lib/cabinet/charts';
import { MONO, RADIUS, SANS } from './tokens';

const GRID = 'var(--pd-divider)';
const MUTED = 'var(--pd-ink-muted)';
const INK = 'var(--pd-ink)';

const svgStyle: CSSProperties = { width: '100%', height: 'auto', display: 'block' };

/**
 * Рамка рисунка: график не сжимается мельче своего поля.
 *
 * Рисунок тянулся на ширину карточки и вместе с ней сжимался: при поле в
 * 560 px на карточке в 470 (окно 1100 px) подписи в 12 px выходили по
 * 10 px, на телефоне — по 7. Правило «кегль не ниже 12 px» нарушалось на
 * каждом графике, а машинный обход его не видел — текст внутри SVG он
 * пропускал (решение Р-209). Теперь рисунок не уже своего поля: где
 * карточка уже, он прокручивается вбок, и область прокрутки получает
 * фокус и имя, как у широких таблиц (решение Р-168). Поля рисунков
 * подобраны так, чтобы на компьютере от 1100 px прокрутки не было.
 */
function Frame({
  width,
  title,
  latest = false,
  children,
}: {
  width: number;
  title: string;
  /**
   * Ряд по времени: где рисунок шире области, она открывается у правого
   * края — последний месяц на виду, прокрутка влево ведёт к прошлым. Без
   * сценария: область — справа налево, рисунок внутри — слева направо;
   * порядок в разметке, фокус и имя области прежние (решение Р-753;
   * Р-168, Р-209). Где рисунок входит целиком, вид не меняется.
   */
  latest?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={title}
      tabIndex={0}
      style={{ overflowX: 'auto', ...(latest ? { direction: 'rtl' as const } : {}) }}
    >
      <div style={{ minWidth: width, ...(latest ? { direction: 'ltr' as const } : {}) }}>{children}</div>
    </div>
  );
}

/** Маркер ряда в легенде. Набор радиусов закрыт: 6 — подсветка. */
const swatch: CSSProperties = {
  width: 12,
  height: 12,
  borderRadius: 6,
  border: '1px solid var(--pd-edge-neutral)',
  display: 'inline-block',
};

function Axis({
  padL,
  padT,
  iw,
  ih,
  max,
  format,
  count = 4,
}: {
  padL: number;
  padT: number;
  iw: number;
  ih: number;
  max: number;
  format: (value: number) => string;
  count?: number;
}) {
  return (
    <g>
      {ticks(max, count).map((value, index) => {
        const y = padT + (index / count) * ih;
        return (
          <g key={index}>
            <line
              x1={padL}
              y1={y}
              x2={padL + iw}
              y2={y}
              stroke={GRID}
              strokeWidth={1}
              strokeDasharray={index === count ? undefined : '1 3'}
            />
            <text x={padL - 7} y={y + 3.5} textAnchor="end" fontSize={12} fill={MUTED}>
              {format(value)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export interface BarDatum {
  readonly label: string;
  readonly value: number;
  readonly color?: string;
}

/** Вертикальные столбцы: шкала слева, подпись значения над столбцом. */
export function BarChart({
  data,
  format = compactNumber,
  title,
  height = 260,
  width = 720,
  unit,
  integer = false,
  latest = false,
}: {
  data: readonly BarDatum[];
  format?: (value: number) => string;
  title: string;
  height?: number;
  /**
   * Ширина поля рисунка. Рисунок растягивается по ширине карточки, и при
   * поле 720 px в карточке шириной 1160 всё увеличивается в полтора раза:
   * кегль 12 показывается как 19, а столбцов в ряду помещается в полтора
   * раза меньше. На широкой карточке поле задаётся по месту (Р-175).
   */
  width?: number;
  /**
   * Единица величины. Вынесенная в шкалу, она укорачивает подпись над
   * столбцом с «570 тыс» до «570» — и подписанными оказываются все
   * столбцы, а не каждый третий.
   */
  unit?: string;
  /** Счётный ряд: деления шкалы только на целых (решение Р-684). */
  integer?: boolean;
  /** Ряд по месяцам: на узком экране открывается на последнем (Р-753). */
  latest?: boolean;
}) {
  const W = width;
  const H = height;
  const top = Math.max(0, ...data.map((item) => item.value));
  const { max, count } = integer ? integerScale(top) : { max: niceCeil(top || 1), count: 4 };
  // Левое поле — по самой длинной подписи шкалы (решение Р-685).
  const pad = { t: 26, r: 14, b: 36, l: axisPad(ticks(max, count).map(format)) };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const n = Math.max(1, data.length);
  const gap = Math.max(6, (iw * 0.012 * 8) / n);
  const bw = Math.min(64, (iw - gap * (n - 1)) / n);
  const x0 = pad.l + (iw - (bw * n + gap * (n - 1))) / 2;

  /**
   * Прореживание подписей.
   *
   * При двух десятках столбцов подписи месяцев сливались в сплошную строку
   * («фев 24мар 24апр 24»), а числа над соседними столбцами наезжали друг
   * на друга. Подпись месяца занимает около 46 px при кегле 12, число —
   * около 54. Если шаг столбца меньше, показывается каждая k-я подпись;
   * отсчёт ведётся от последнего столбца, поэтому свежий месяц подписан
   * всегда, а расстановка остаётся равномерной. Значения остальных
   * столбцов не теряются: они в подсказке и в таблице под графиком.
   */
  const step = bw + gap;
  const everyLabel = Math.max(1, Math.ceil(46 / step));
  // Ширина числа считается по самой длинной подписи ряда, а не берётся
  // постоянной: «570» занимает втрое меньше «1 250 000 ₽», и мерить их
  // одной меркой значит прореживать подписи там, где они помещаются все.
  const valueWidth = Math.max(
    16,
    ...data.map((item) => (item.value === 0 ? 0 : format(item.value).length * 7 + 8)),
  );
  const everyValue = Math.max(1, Math.ceil(valueWidth / step));

  return (
    <Frame width={W} title={title} latest={latest}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" style={svgStyle}
        fontFamily={SANS} role="img" aria-label={title}>
        <Axis padL={pad.l} padT={pad.t} iw={iw} ih={ih} max={max} count={count} format={format} />
        {unit === undefined ? null : (
          <text x={4} y={12} textAnchor="start" fontSize={12} fill={MUTED}>
            {unit}
          </text>
        )}
        {/* Столбцы рисуются первыми, подписи — следом: иначе соседний столбец
            ложится поверх уже написанного числа и срезает его («175 ть»). */}
        {data.map((item, index) => {
          const x = x0 + index * (bw + gap);
          const h = max > 0 ? (item.value / max) * ih : 0;
          return (
            <g key={`bar-${item.label}-${index}`}>
              <title>{`${item.label}: ${format(item.value)}`}</title>
              <path
                d={topRoundedBar(x, pad.t + ih - h, bw, Math.max(0, h), 5)}
                fill={item.color ?? seriesColor(1)}
              />
            </g>
          );
        })}
        {data.map((item, index) => {
          const x = x0 + index * (bw + gap);
          const h = max > 0 ? (item.value / max) * ih : 0;
          const y = pad.t + ih - h;
          return (
            <g key={`label-${item.label}-${index}`}>
              {item.value === 0 || (n - 1 - index) % everyValue !== 0 ? null : (
                <text x={x + bw / 2} y={y - 6} textAnchor="middle" fontSize={12} fontWeight={500} fill={INK}>
                  {format(item.value)}
                </text>
              )}
              {(n - 1 - index) % everyLabel === 0 ? (
                <text x={x + bw / 2} y={H - 12} textAnchor="middle" fontSize={12} fill={MUTED}>
                  {item.label}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

/**
 * Горизонтальное ранжирование: длинные подписи слева, значение справа.
 *
 * Собрано блоками, а не рисунком (решение Р-212). В SVG ширину подписи
 * нельзя измерить, и её оценивали по числу знаков — мера расходилась с
 * гарнитурой, и начало названия срезалось (Р-204); на телефоне рисунок в
 * 460 px уходил в прокрутку вбок (Р-209). Блоки делят ширину сами:
 * подпись режется многоточием по месту, полоса занимает остаток, кегль
 * остаётся 12 px на любой ширине, прокрутки нет.
 */
export function RankChart({
  data,
  format = compactNumber,
  title,
  labelWidth = 200,
}: {
  data: readonly BarDatum[];
  format?: (value: number) => string;
  title: string;
  labelWidth?: number;
  /** Прежнее поле рисунка; блокам оно не нужно. */
  width?: number;
}) {
  const max = Math.max(1, ...data.map((item) => item.value));
  return (
    <div
      role="img"
      aria-label={title}
      style={{
        display: 'grid',
        gridTemplateColumns: `min(${labelWidth}px, 42%) minmax(0,1fr) auto`,
        columnGap: 10,
        rowGap: 14,
        alignItems: 'center',
        padding: '6px 0',
        fontFamily: SANS,
        fontSize: 12,
        lineHeight: 1.4,
        color: INK,
      }}
    >
      {data.map((item, index) => (
        <Fragment key={`${item.label}-${index}`}>
          <span
            title={item.label}
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              textAlign: 'right',
            }}
          >
            {item.label}
          </span>
          <span
            style={{
              display: 'block',
              height: 16,
              borderRadius: RADIUS.pill,
              background: GRID,
              overflow: 'hidden',
            }}
          >
            <span
              style={{
                display: 'block',
                width: `${rankShare(item.value, max)}%`,
                height: '100%',
                borderRadius: RADIUS.pill,
                background: item.color ?? seriesColor(1),
              }}
            />
          </span>
          <span style={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums', minWidth: 24 }}>
            {format(item.value)}
          </span>
        </Fragment>
      ))}
    </div>
  );
}

export interface Series {
  readonly name: string;
  readonly points: readonly number[];
  readonly color?: string;
}

/** Линии по общей шкале с подписанной осью категорий. */
export function LineChart({
  categories,
  series,
  format = compactNumber,
  title,
  height = 280,
  width = 720,
  integer = false,
  latest = false,
}: {
  categories: readonly string[];
  series: readonly Series[];
  format?: (value: number) => string;
  title: string;
  height?: number;
  /** Ширина поля рисунка; на широкой карточке задаётся по месту (Р-176). */
  width?: number;
  /** Счётный ряд: деления шкалы только на целых (решение Р-684). */
  integer?: boolean;
  /** Ряд по месяцам: на узком экране открывается на последнем (Р-753). */
  latest?: boolean;
}) {
  const W = width;
  const H = height;
  const top = Math.max(1, ...series.flatMap((line) => [...line.points]));
  const { max, count } = integer ? integerScale(top) : { max: niceCeil(top), count: 4 };
  // Левое поле — по самой длинной подписи шкалы (решение Р-685).
  const pad = { t: 26, r: 16, b: 34, l: axisPad(ticks(max, count).map(format)) };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const xAt = (index: number): number =>
    pad.l + (categories.length <= 1 ? iw / 2 : (index / (categories.length - 1)) * iw);
  const yAt = (value: number): number => pad.t + ih - (value / max) * ih;
  /**
   * Прореживание подписей — то же правило, что у столбчатой диаграммы.
   *
   * Прежде шаг задавался числом («не больше двенадцати подписей») и не
   * зависел ни от ширины поля, ни от длины метки, а отсчёт вёлся от
   * начала ряда: на тридцати двух месяцах подписанным оказывался каждый
   * третий начиная с первого, и самый свежий месяц — тот, ради которого
   * на график и смотрят, — оставался без подписи (решение Р-176).
   * Крайние подписи прижаты к краю, и соседней нужно до них полторы
   * ширины подписи, а не одна (решение Р-685).
   */
  const gapX = categories.length <= 1 ? iw : iw / (categories.length - 1);
  const labelled = new Set(categoryLabels(categories.length, gapX));

  return (
    <Frame width={W} title={title} latest={latest}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" style={svgStyle}
        fontFamily={SANS} role="img" aria-label={title}>
        <Axis padL={pad.l} padT={pad.t} iw={iw} ih={ih} max={max} count={count} format={format} />
        {series.map((line, lineIndex) => {
          const color = line.color ?? seriesColor(lineIndex);
          const points = line.points.map((value, index) => ({ x: xAt(index), y: yAt(value) }));
          return (
            <g key={line.name}>
              <path
                d={smoothPath(points, pad.t + ih)}
                fill="none"
                stroke={color}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {points.map((point, index) => (
                <g key={index}>
                  <title>{`${line.name} · ${categories[index] ?? ''}: ${format(line.points[index] ?? 0)}`}</title>
                  <circle cx={point.x} cy={point.y} r={3} fill={color} stroke="var(--pd-ink-inverse)" strokeWidth={1.5} />
                </g>
              ))}
            </g>
          );
        })}
        {categories.map((category, index) =>
          labelled.has(index) ? (
            <text
              key={`tick-${category}-${index}`}
              x={xAt(index)}
              y={H - 10}
              /* Крайние подписи якорятся по краю поля: центрированная
                 подпись последней точки наполовину уходила за границу
                 рисунка и обрезалась («сен 2»). */
              textAnchor={index === 0 ? 'start' : index === categories.length - 1 ? 'end' : 'middle'}
              fontSize={12}
              fill={MUTED}
            >
              {category}
            </text>
          ) : null,
        )}
      </svg>
    </Frame>
  );
}

export interface Segment {
  readonly label: string;
  readonly value: number;
  readonly color?: string;
}

/** Кольцо со сводкой в центре. */
export function DonutChart({
  segments,
  center,
  centerLabel,
  title,
}: {
  segments: readonly Segment[];
  center: string;
  centerLabel: string;
  title: string;
}) {
  const W = 260;
  const H = 260;
  const cx = W / 2;
  const cy = H / 2;
  const outer = W / 2 - 6;
  const inner = outer * 0.66;
  const total = segments.reduce((acc, segment) => acc + segment.value, 0);

  let angle = -Math.PI / 2;
  // Цвет назначается по месту в исходном ряду, а не в отобранном: пока
  // индекс считался после отбрасывания пустых секторов, первый же тип с
  // нулевой суммой сдвигал цвета всех последующих относительно легенды
  // (решение Р-175).
  const arcs = segments
    .map((segment, index) => ({ segment, index }))
    .filter(({ segment }) => segment.value > 0)
    .map(({ segment, index }) => {
      const to = angle + (segment.value / total) * Math.PI * 2;
      const path = donutArc(cx, cy, outer, inner, angle, to);
      angle = to;
      return { path, segment, index };
    });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" style={svgStyle}
      fontFamily={SANS} role="img" aria-label={title}>
      {total <= 0 ? (
        <>
          <circle cx={cx} cy={cy} r={(outer + inner) / 2} fill="none" stroke={GRID} strokeWidth={outer - inner} />
          <text x={cx} y={cy} textAnchor="middle" fontSize={12} fill={MUTED}>
            нет данных
          </text>
        </>
      ) : (
        <>
          {arcs.map(({ path, segment, index }) => (
            <path
              key={segment.label}
              d={path}
              fill={segment.color ?? seriesColor(index)}
              stroke="var(--pd-ink-inverse)"
              strokeWidth={1}
            >
              <title>{`${segment.label}: ${Math.round((segment.value / total) * 100)} %`}</title>
            </path>
          ))}
          <text x={cx} y={cy - 3} textAnchor="middle" fontSize={17} fontWeight={500} fill={INK}>
            {center}
          </text>
          <text x={cx} y={cy + 16} textAnchor="middle" fontSize={12} fill={MUTED} fontFamily={MONO}>
            {centerLabel}
          </text>
        </>
      )}
    </svg>
  );
}

/**
 * Полоса долей: сегменты клиентов, структура портфеля.
 *
 * Собрана блоками, а не рисунком: прежде это был SVG с
 * `preserveAspectRatio="none"`, и подписи долей внутри него растягивались
 * и сжимались по горизонтали вместе с полосой (решение Р-209). Ширина
 * сегмента задаётся долей, кегль остаётся кеглем.
 */
export function StackBar({
  segments,
  title,
}: {
  segments: readonly Segment[];
  title: string;
  /** Прежнее поле рисунка; полосе из блоков оно не нужно. */
  width?: number;
}) {
  const total = segments.reduce((acc, segment) => acc + segment.value, 0);
  return (
    <div
      role="img"
      aria-label={title}
      style={{
        display: 'flex',
        gap: 2,
        height: 22,
        borderRadius: RADIUS.pill,
        overflow: 'hidden',
        background: GRID,
      }}
    >
      {segments.map((segment, index) => {
        const share = total > 0 ? (segment.value / total) * 100 : 0;
        if (share <= 0) return null;
        return (
          <span
            key={segment.label}
            title={`${segment.label}: ${segment.value}`}
            style={{
              flex: `0 0 ${share}%`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minWidth: 0,
              overflow: 'hidden',
              background: segment.color ?? seriesColor(index),
              color: seriesInkDark(index) ? INK : 'var(--pd-ink-inverse)',
              fontFamily: SANS,
              fontSize: 12,
              lineHeight: 1.4,
              whiteSpace: 'nowrap',
            }}
          >
            {/* Доля подписана прямо в сегменте, где он вмещает подпись:
                иначе смысл держался бы на одной заливке. */}
            {share < 7 ? null : `${Math.round(share)} %`}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Подпись под графиком: цвет — ряд.
 *
 * Два вида. Поток с переносом годится, когда подписей три-четыре и они
 * короткие. Столбец (`column`) нужен кольцу: в потоке шесть длинных
 * названий вставали в две колонки, порядок чтения рвался, и найти в них
 * нужный тип было нельзя. В столбце порядок строгий — тот же, что у
 * секторов, — а сумма и доля стоят столбиком и сравниваются по разряду.
 * Легенда со значениями и есть текстовый дублёр кольца: доля больше не
 * живёт в одной подсказке под мышью (решение Р-175).
 *
 * Столбец подписи не уже самого длинного слова: сумма и доля сжимали его
 * до 74 px, и общее правило переноса рвало слово посередине — «Действую /
 * щие · 10». Подпись переносится только по пробелам (решение Р-687).
 */
export function Legend({
  items,
  column = false,
}: {
  items: readonly { label: string; color: string; value?: string; share?: string }[];
  column?: boolean;
}) {
  if (column) {
    return (
      <ul style={{ margin: '12px 0 0', padding: 0, listStyle: 'none', display: 'grid', gap: 10 }}>
        {items.map((item) => (
          <li
            key={item.label}
            style={{
              display: 'grid',
              gridTemplateColumns: '12px minmax(min-content,1fr) auto auto',
              alignItems: 'baseline',
              gap: 12,
              fontFamily: SANS,
              fontSize: 13,
              lineHeight: 1.5,
              color: 'var(--pd-ink-secondary)',
            }}
          >
            <i aria-hidden="true" style={{ ...swatch, background: item.color }} />
            <span style={{ overflowWrap: 'normal' }}>{item.label}</span>
            <span style={{ color: INK, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
              {item.value ?? ''}
            </span>
            <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 46, textAlign: 'right' }}>
              {item.share ?? ''}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 12 }}>
      {items.map((item) => (
        <span
          key={item.label}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontFamily: SANS, fontSize: 13, color: 'var(--pd-ink-secondary)' }}
        >
          <i aria-hidden="true" style={{ ...swatch, background: item.color }} />
          {item.label}
          {item.value === undefined ? null : <b style={{ color: INK, fontWeight: 500 }}>{item.value}</b>}
        </span>
      ))}
    </div>
  );
}

/**
 * Шкала готовности работы — стандартная полоса загрузки (решение Р-1058).
 *
 * Прежняя волна (Р-186, Р-209) читалась как украшение, а не как шкала:
 * владелец попросил привычную полосу. Полоса разбита на отрезки по числу
 * этапов, завершённые залиты: по ней видно, сколько этапов пройдено и
 * сколько осталось, не считая.
 *
 * Полоса — `role="progressbar"` со значением и словесным описанием: так
 * готовность прочтёт и читалка, а не только глаз. Число процентов рядом
 * с полосой для читалки скрыто, чтобы не звучать дважды.
 *
 * Пустая шкала рисуется засечкой у левого края: заказчик должен видеть,
 * что счёт начат, а не что рисунка нет вовсе. Ширина считается из доли и
 * числа этапов, без текущего времени: снимки прототипа совпадают
 * побайтно при повторной съёмке (Р-186).
 */
export function StageProgressBar({
  share,
  done,
  total,
  label = 'Готовность работы',
}: {
  share: number;
  done: number;
  total: number;
  label?: string;
}) {
  const value = Math.max(0, Math.min(100, Math.round(share)));
  const text =
    total === 0
      ? 'План работы ещё составляется'
      : `${value} %: завершено этапов ${done} из ${total}`;
  // Полоса делится на столько отрезков, сколько в плане этапов: просвет
  // между отрезками — фон карточки, поэтому деления читаются одинаково и
  // на белой карточке, и на тонированной «ждёт вас». Пустой план — один
  // отрезок с засечкой у левого края.
  const parts = Math.max(1, total);
  // Заливка считается из числа этапов, а не из округлённой доли: при 2 из 3
  // «67 %» дало бы третьему отрезку лишнюю засечку.
  const filled = total === 0 ? 0 : Math.max(0, Math.min(total, done));
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-valuetext={text}
      style={{ display: 'flex', gap: 3, height: 10 }}
    >
      {Array.from({ length: parts }, (_, index) => {
        const part = Math.max(0, Math.min(1, filled - index));
        return (
          <span
            key={index}
            style={{
              flex: '1 1 0',
              minWidth: 0,
              borderRadius: RADIUS.pill,
              background: 'var(--pd-accent-mark)',
              overflow: 'hidden',
            }}
          >
            {total === 0 && index === 0 ? (
              <span style={{ display: 'block', width: 6, height: '100%', background: 'var(--pd-accent)' }} />
            ) : part === 0 ? null : (
              <span
                style={{
                  display: 'block',
                  width: `${(part * 100).toFixed(2)}%`,
                  height: '100%',
                  borderRadius: RADIUS.pill,
                  background: 'var(--pd-accent)',
                }}
              />
            )}
          </span>
        );
      })}
    </span>
  );
}

export { compactMoney, compactNumber, seriesColor };

/**
 * Мини-график плитки «Пульса» на «Сводке» (решение Р-585): форма ряда без
 * осей и подписей. Число и сравнение стоят в плитке текстом, поэтому
 * рисунок для читалки скрыт: вывод не существует только картинкой.
 * Отрезки прямые, без сглаживания: сглаженная линия уходила бы ниже нуля
 * между двумя пустыми днями и рисовала спад, которого не было.
 */
export function Sparkline({ points, height = 36 }: { points: readonly number[]; height?: number }) {
  if (points.length < 2) return null;
  const W = 160;
  const H = height;
  const pad = 3;
  const max = Math.max(0, ...points);
  const xAt = (index: number) => pad + (index / (points.length - 1)) * (W - 2 * pad);
  const yAt = (value: number) => (max === 0 ? H - pad : pad + (H - 2 * pad) - (value / max) * (H - 2 * pad));
  const line = points.map((value, index) => `${index === 0 ? 'M' : 'L'} ${xAt(index).toFixed(1)} ${yAt(value).toFixed(1)}`).join(' ');
  const area = `${line} L ${xAt(points.length - 1).toFixed(1)} ${H} L ${xAt(0).toFixed(1)} ${H} Z`;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block', width: '100%', height: H, marginTop: 12 }}
    >
      <path d={area} style={{ fill: 'var(--pd-accent-tint)' }} />
      <path
        d={line}
        vectorEffect="non-scaling-stroke"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        style={{ fill: 'none', stroke: 'var(--pd-accent)' }}
      />
    </svg>
  );
}
