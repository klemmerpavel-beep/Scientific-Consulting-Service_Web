/**
 * Демо-кабинет на отдельном вымышленном наполнении (решение Р-1044; ответ
 * владельца 02.12.2026 «Условные суммы»).
 *
 * Прежде демо-копия была снята с базы прототипа, где работы показательного
 * клиента взяты из обезличенного свода книги заказов (Р-141): суммы и
 * сроки настоящие. Теперь она снимается с базы `scripts/seed-demo.ts`, и
 * подпись «Демонстрация на вымышленных данных» точна. Проверяется: ни одна
 * сумма демо не совпадает с суммами свода и приёмочной копии, ни одна дата
 * — с датами свода; транши сходятся с договором; подпись на каждом экране;
 * словарь сервиса — сопровождение, без обещаний; вход по каталожному
 * адресу `/demo-cabinet` переводится на «Мои работы».
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const DEMO = path.join(ROOT, 'app', 'public', 'demo-cabinet');
const PREVIEW = path.join(ROOT, 'app', 'public', 'cabinet-preview');
const PROTOTYPE_CLIENT = path.join(ROOT, 'design', 'cabinet-prototype', 'client');
const BOOK = JSON.parse(readFileSync(path.join(ROOT, 'app', 'scripts', 'data', 'book.json'), 'utf8')) as {
  orders: { orderedOn: string | null; dueOn: string | null; cost: number; paid: number }[];
};
const SEED = readFileSync(path.join(ROOT, 'app', 'scripts', 'seed-demo.ts'), 'utf8');

function files(root: string, ext: string): string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(ext))
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort();
}

/** Видимый текст экрана: без разметки и стилей, неразрывные пробелы — обычные. */
function visible(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/<style[\s\S]*?<\/style>/gu, ' ')
    .replace(/<[^>]+>/gu, ' ')
    .replace(/&nbsp;|&#160;|[  ]/gu, ' ')
    .replace(/&amp;/gu, '&')
    .replace(/\s+/gu, ' ');
}

/** Суммы в рублях: «475 000 ₽», «−60 000 ₽». Ноль суммой не считается. */
function amounts(text: string): number[] {
  return [...text.matchAll(/(\d{1,3}(?: \d{3})+|\d+) ₽/gu)].map((m) => Number(m[1]!.replace(/ /gu, ''))).filter((n) => n > 0);
}

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

/** Даты вида «24 ноября 2026». */
function dates(text: string): string[] {
  return [...text.matchAll(new RegExp(`(\\d{1,2}) (${MONTHS.join('|')}) (\\d{4})`, 'gu'))].map((m) => `${m[1]} ${m[2]} ${m[3]}`);
}

function spoken(iso: string): string {
  const [year, month, dayOfMonth] = iso.split('-').map(Number);
  return `${dayOfMonth} ${MONTHS[month! - 1]} ${year}`;
}

const pages = () => files(DEMO, '.html').map((name) => path.join(DEMO, name));
const demoText = () => pages().map(visible).join('\n');

describe('демо-кабинет: суммы и сроки вымышленные (Р-1044)', () => {
  it('ни одна сумма демо не совпадает с суммами свода книги заказов и приёмочной копии', () => {
    const shown = new Set(amounts(demoText()));
    assert.ok(shown.size >= 6, `сумм в демо слишком мало: ${[...shown].join(', ')}`);
    const taken = new Set<number>();
    for (const order of BOOK.orders) for (const n of [order.cost, order.paid, order.cost - order.paid]) taken.add(n);
    for (const root of [PREVIEW, PROTOTYPE_CLIENT]) {
      for (const name of files(root, '.html')) for (const n of amounts(visible(path.join(root, name)))) taken.add(n);
    }
    assert.deepEqual([...shown].filter((n) => taken.has(n)), []);
  });

  it('ни одна дата демо не совпадает с датами свода книги заказов', () => {
    const shown = new Set(dates(demoText()));
    assert.ok(shown.size >= 10, 'дат в демо слишком мало — проверка ничего не ловит');
    const book = new Set<string>();
    for (const order of BOOK.orders) for (const iso of [order.orderedOn, order.dueOn]) if (iso !== null) book.add(spoken(iso));
    assert.deepEqual([...shown].filter((day) => book.has(day)), []);
  });

  it('наполнение демо не читает свод книги заказов', () => {
    // Свод читается файлом; наполнение демо файлов не читает вовсе.
    assert.doesNotMatch(SEED, /readFileSync|node:fs/u);
  });

  it('работы — свои: ни одного кода работы и номера договора прототипа', () => {
    const own = new Set(files(DEMO, '.html').map((name) => /^projects\/(PD-\d{4}-\d{3})\//u.exec(name)?.[1]).filter(Boolean));
    const prototype = new Set(files(PROTOTYPE_CLIENT, '.html').map((name) => /^projects\/(PD-\d{4}-\d{3})\//u.exec(name)?.[1]).filter(Boolean));
    assert.ok(own.size >= 2, 'в демо меньше двух работ');
    assert.deepEqual([...own].filter((code) => prototype.has(code)), []);
  });

  it('оплаты сходятся: платежи складываются в сумму договора, получено — оплаченные платежи', () => {
    const payments = files(DEMO, '.html').filter((name) => /^projects\/[^/]+\/payments\/index\.html$/u.test(name));
    assert.ok(payments.length >= 2, 'экранов оплат меньше двух');
    for (const name of payments) {
      const text = visible(path.join(DEMO, name));
      // Ноль — тоже итог: «Получено» у начатой работы, «Осталось оплатить» у
      // завершённой (Р-1110); `amounts` нули отбрасывает.
      const figure = (label: string) => {
        const found = new RegExp(`${label} ([\\d ]+) ₽`, 'u').exec(text)?.[1];
        return found === undefined ? undefined : Number(found.replace(/ /gu, ''));
      };
      const total = figure('Сумма договора');
      const received = figure('Получено');
      const left = figure('Осталось оплатить');
      assert.ok(total !== undefined && received !== undefined && left !== undefined, `${name}: нет итогов договора`);
      const list = text.slice(text.indexOf('Платежи'), text.indexOf('Документы по договору'));
      const rows = [...list.matchAll(/(оплачен|счёт ещё не выставлен|ожидает оплаты|срок оплаты)[^₽]*?(\d{1,3}(?: \d{3})+) ₽/gu)];
      const tranches = amounts(list);
      assert.equal(tranches.reduce((sum, n) => sum + n, 0), total, `${name}: платежи не складываются в договор`);
      assert.equal(received + left, total, `${name}: получено и остаток не дают договор`);
      assert.ok(rows.length >= 1, `${name}: платежи не найдены`);
    }
  });
});

describe('демо-кабинет: подпись и словарь (Р-1044)', () => {
  it('подпись «Демонстрация на вымышленных данных» — на каждом экране', () => {
    assert.ok(pages().length >= 10);
    for (const file of pages()) {
      assert.ok(readFileSync(file, 'utf8').includes('<strong>Демонстрация на вымышленных данных.</strong>'), path.relative(DEMO, file));
    }
  });

  it('модель сервиса — сопровождение: ни «написания», ни «под ключ», ни гарантий исхода', () => {
    for (const file of pages()) {
      const text = visible(file);
      assert.doesNotMatch(text, /написани|напишем|под ключ|гаранти|успешн\w* защит|защита обеспечен/iu, path.relative(DEMO, file));
    }
    assert.match(demoText(), /Сопровождение/u);
  });

  it('клиенту сотрудники — без ФИО; внутренней переписки и денег практики нет', () => {
    const staff = [...SEED.matchAll(/fullName: '([^']+)', role: '(?:MANAGER|EXPERT|HEAD)'/gu)].map((m) => m[1]!);
    assert.ok(staff.length >= 2, 'ФИО сотрудников в наполнении не найдены — проверка ничего не ловит');
    for (const file of pages()) {
      const html = readFileSync(file, 'utf8');
      for (const person of staff) {
        for (const part of person.split(' ')) assert.ok(!html.includes(part), `${path.relative(DEMO, file)}: «${part}»`);
      }
      for (const trace of ['Внутренняя переписка', 'Выплата куратору', 'Маржа', 'маржа', 'curator@', 'manager@', 'Вымышленный экономический']) {
        assert.ok(!html.includes(trace), `${path.relative(DEMO, file)}: ${trace}`);
      }
    }
  });
});

describe('демо-кабинет: адрес входа (Р-1044)', () => {
  it('вход — /demo-cabinet/projects/index.html; /demo-cabinet переводится на него', async () => {
    assert.ok(existsSync(path.join(DEMO, 'projects', 'index.html')));
    const { default: config } = await import('../next.config.mjs');
    const rules = (await config.redirects!()) as { source: string; destination: string; permanent: boolean }[];
    const rule = rules.find((r) => r.source === '/demo-cabinet');
    assert.ok(rule, 'нет правила /demo-cabinet');
    assert.equal(rule.destination, '/demo-cabinet/projects/index.html');
    assert.equal(rule.permanent, false);
  });
});
