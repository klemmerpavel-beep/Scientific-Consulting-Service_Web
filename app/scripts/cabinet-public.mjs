/**
 * Что из снимка прототипа кабинета не публикуется наружу (решение Р-1043).
 *
 * Снимок `design/cabinet-prototype/` снят обходом всех экранов четырёх
 * ролей и лежит в репозитории целиком: по нему работают правила облика,
 * обход облика и axe. Наружу он уходит копиями — по прямой ссылке без
 * входа: `prodisser.ru/cabinet-preview/` (`buildPortable`, Р-174),
 * статическая витрина GitHub Pages `…/cabinet/` (`writeCabinetPrototype`,
 * Р-139) и переносимая копия для второй площадки (Р-144). Раздел
 * руководителя «Реклама» показывает реестр продвижения и документ
 * «Экономика заявки» со сводом книги заказов — выручкой, оплатами,
 * целевой маржей, бюджетами кампаний и выводами о договорах. Ответ
 * владельца 02.12.2026: «Убрать «Рекламу» из копии».
 *
 * Здесь — единственный перечень исключённого и правило, по которому
 * исключение делается при сборке каждой копии: каталог раздела не
 * копируется, карточка раздела на экране «Инструменты» снимается, а любая
 * другая ссылка в исключённый каталог роняет сборку — так экран, который
 * впервые сошлётся на раздел, не выйдет наружу ссылкой в пустоту.
 */

import path from 'node:path';

/** Каталоги снимка (от его корня), которые наружу не публикуются. */
export const PUBLIC_EXCLUDED = ['head/manage/ads'];

/** Путь снимка с разделителем `/`. */
const posix = (name) => name.split(path.sep).join('/');

/** Лежит ли файл или каталог снимка внутри исключённого. */
export function isExcluded(relative) {
  const name = posix(relative).replace(/^\.\/|\/$/gu, '');
  return PUBLIC_EXCLUDED.some((dir) => name === dir || name.startsWith(`${dir}/`));
}

/** Ведёт ли ссылка с экрана `from` (путь от корня снимка) в исключённый каталог. */
function pointsInside(from, target) {
  if (target === '' || /^(?:[a-z]+:|#|\/\/|\/)/u.test(target)) return false;
  const plain = target.split('#')[0].split('?')[0];
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(posix(from)), plain));
  return isExcluded(resolved);
}

/** «1 раздел», «3 раздела», «7 разделов». */
function sections(count) {
  const tens = count % 100;
  const ones = count % 10;
  const word = tens >= 11 && tens <= 14 ? 'разделов' : ones === 1 ? 'раздел' : ones >= 2 && ones <= 4 ? 'раздела' : 'разделов';
  return `${count} ${word}`;
}

/** Снимает карточки, ведущие в исключённый раздел; отдаёт текст и их число. */
function dropCards(html, from) {
  let dropped = 0;
  const out = html.replace(/<li\b[^>]*>(?:(?!<\/?li\b)[\s\S])*?<\/li>/gu, (card) => {
    const links = [...card.matchAll(/href="([^"]*)"/gu)].map((match) => match[1]);
    if (!links.some((target) => pointsInside(from, target))) return card;
    dropped += 1;
    return '';
  });
  return { out, dropped };
}

/**
 * Убирает с экрана ссылки на исключённые разделы.
 *
 * Раздел открывается карточкой-ссылкой в перечне (`<li>` с растянутой
 * ссылкой `cab-stretch`) — карточка снимается целиком, а счётчик группы
 * («8 разделов» в заголовке свёртки) уменьшается на число снятых карточек.
 * Ссылка в любом другом месте экрана — ошибка сборки, а не тихий переход.
 */
export function scrubExcluded(html, from) {
  let out = html.replace(/<details\b[^>]*>(?:(?!<details\b)[\s\S])*?<\/details>/gu, (group) => {
    const { out: kept, dropped } = dropCards(group, from);
    if (dropped === 0) return group;
    return kept.replace(
      /(<span\b[^>]*>)(\d+) раздел(?:а|ов)?(<\/span><\/summary>)/u,
      (whole, open, count, close) => `${open}${sections(Number(count) - dropped)}${close}`,
    );
  });
  out = dropCards(out, from).out;
  const left = [...out.matchAll(/href="([^"]*)"/gu)].map((match) => match[1]).filter((target) => pointsInside(from, target));
  if (left.length > 0) {
    throw new Error(`Публичная копия: ${posix(from)} ссылается на исключённый раздел — ${left.join(', ')} (Р-1043)`);
  }
  return out;
}
