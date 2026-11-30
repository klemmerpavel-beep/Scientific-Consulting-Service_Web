/**
 * Своя форма заявки на посадочных услуг (решение Р-1029; аудит конверсии
 * 29.11.2026, пункты 1.1 и 2.2; ответ владельца 29.11.2026, указание
 * 30.11.2026 «принято. приступить к работе»).
 *
 * - Последний раздел посадочной — `section#request` с одной формой; окно
 *   заявки показывает эту же форму, заголовок окна — `data-pd-rq-title`.
 * - Форма — копия нижней формы разводящей страницы своего направления:
 *   поля, порядок, обязательность, подсказки, ловушка, переключатель
 *   контакта и обе отметки согласия совпадают до символа (152-ФЗ: состав
 *   полей и тексты отметок заморожены, CONSENT_VERSION прежний). Отличаются
 *   только id, имена значений логики и строка благодарности.
 * - Источник заявки — страница: код в компоненте равен адресу страницы и
 *   есть в `lib/lead-sources.ts`.
 * - Кнопка первого экрана ведёт к форме страницы (`#request`, метка окна
 *   `data-pd-rq`), а не на форму разводящей страницы.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, it } from 'node:test';

import { leadSourceGroup } from '../src/lib/lead-sources.ts';
import { leadSchema } from '../src/lib/lead-schema.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

const NB = '\u00a0';
const SAMPLES = {
  MainPage: { group: 'postgrad', thanks: `Заявка принята${NB}— свяжемся, чтобы согласовать время консультации.` },
  StudentsPage: { group: 'students', thanks: 'Заявка принята. Предложим время консультации.' },
  BusinessPage: { group: 'business', thanks: 'Заявка принята. Менеджер пришлёт NDA.' },
} as const;

/**
 * Посадочные со своей формой. Пилот (по одной на каждый вид формы); при
 * тираже сюда добавляются остальные восемь, «Контакты» и «Инструменты».
 */
const LANDING_FORMS = [
  { design: 'NormPage', route: 'normokontrol', sample: 'MainPage', title: 'Заявка: нормоконтроль диссертации' },
  { design: 'DefensePage', route: 'zashchita-diploma', sample: 'StudentsPage', title: 'Заявка: защита диплома' },
  { design: 'NiokrPage', route: 'niokr', sample: 'BusinessPage', title: `Заявка: НИОКР по${NB}договору` },
] as const;

/** Раздел `#request` макета: от открывающего тега до `</section>`. */
function requestSection(html: string): string {
  const start = html.indexOf('<section id="request"');
  assert.ok(start >= 0, 'нет раздела id="request"');
  return html.slice(start, html.indexOf('</section>', start) + '</section>'.length);
}

function onlyForm(section: string): string {
  const forms = section.match(/<form[\s\S]*?<\/form>/gu) ?? [];
  assert.equal(forms.length, 1, `форм в разделе заявки: ${forms.length}`);
  return forms[0]!;
}

/**
 * Форма без того, что законно различается: id и for, суффиксы имён логики
 * образца (`submitMain`, `contactTabsBottom`, `checkPlainMask`), метка
 * благодарности, её текст и оформление самой карточки формы.
 */
function comparable(form: string): string {
  return form
    .replace(/^<form[^>]*>/u, '<form>')
    .replace(/ (?:id|for)="[^"]*"/gu, '')
    .replace(/\{\{ (\w+?)(?:Main|Bottom)? \}\}/gu, '{{ $1 }}')
    .replace(/\{\{ checkPlainMask \}\}/gu, '{{ checkMask }}')
    .replace(/data-(sent|next)="[\w-]+"/gu, 'data-$1')
    .replace(/(data-sent[\s\S]*?--pd-ok-ink\)">)[^<]+(<\/span>)/u, '$1…$2');
}

function thanks(form: string): string {
  const m = /data-sent="([\w-]+)"[\s\S]*?--pd-ok-ink\)">([^<]+)<\/span>/u.exec(form);
  assert.ok(m, 'нет строки благодарности');
  return m[2]!;
}

/** Список вариантов выбора из логики макета (`terms`, `needs`). */
const optionList = (html: string, key: string) => new RegExp(`\\n      ${key}: (\\[[^\\n]*\\])\\.map\\(label => \\(\\{ label \\}\\)\\),`, 'u').exec(html)?.[1];

describe('своя форма заявки на посадочных (Р-1029)', () => {
  for (const c of LANDING_FORMS) {
    const design = read('design', `${c.design}.dc.html`);
    const tsx = read('app', 'src', 'components', 'pages', `${c.design}.tsx`);
    const sampleHtml = read('design', `${c.sample}.dc.html`);
    const sample = SAMPLES[c.sample];

    describe(`/${c.route}: форма «${c.sample}»`, () => {
      // Разбор — внутри проверок: на макете без раздела заявки падает каждая, а не только сборка набора.
      let section = '', form = '', sampleForm = '';
      beforeEach(() => {
        section = requestSection(design);
        form = onlyForm(section);
        sampleForm = onlyForm(requestSection(sampleHtml));
      });

      it('раздел заявки один, в нём одна форма; заголовок окна — метка раздела', () => {
        assert.equal((design.match(/id="request"/gu) ?? []).length, 1);
        assert.equal((design.match(/<form /gu) ?? []).length, 1);
        assert.match(section, new RegExp(`^<section id="request" data-pd-rq-title="${c.title}" aria-labelledby="[a-z]+-more" class="sv-more"`, 'u'));
        assert.ok(tsx.includes(`data-pd-rq-title="${c.title}"`));
      });

      it('форма — копия нижней формы разводящей страницы поле в поле', () => {
        assert.equal(comparable(form), comparable(sampleForm));
        const fields = (html: string) => [...html.matchAll(/<(input|select|textarea)\b[^>]*\bname="([^"]+)"/gu)].map((m) => m[2]);
        assert.deepEqual(fields(form), fields(sampleForm));
        assert.ok(fields(form).includes('consent') && fields(form).includes('terms') && fields(form).includes('company_website'));
      });

      it('варианты выбора — те же, что у образца', () => {
        for (const key of ['terms', 'needs']) {
          if (!sampleForm.includes(`{{ ${key} }}`)) continue;
          assert.ok(form.includes(`{{ ${key} }}`));
          assert.equal(optionList(design, key), optionList(sampleHtml, key), key);
        }
      });

      it('благодарность — «Заявка принята…» по тексту плана; блок ошибки внутри формы (Р-507)', () => {
        assert.equal(thanks(form), sample.thanks);
        assert.match(form, /<sc-if value="\{\{ error \}\}"[^>]*>\n<div role="alert"/u);
        assert.ok(tsx.includes(`"submit": ${JSON.stringify(sample.thanks)}`));
      });

      it('кнопка первого экрана — к форме страницы с меткой окна; на разводящую страницу ссылок-заявок нет', () => {
        const cta = [...design.matchAll(/<a href="([^"]+)"([^>]*)>Оставить заявку</gu)].map((m) => [m[1], m[2]!.startsWith(' data-pd-rq ')]);
        assert.deepEqual(cta, [['#request', true]]);
        assert.doesNotMatch(design.replace(/<!--[\s\S]*?-->/gu, ''), /\.html#request"/u);
      });

      it('источник заявки — адрес страницы; код есть в перечне, направление — как у образца', () => {
        assert.ok(tsx.includes(`submitLead(e, "${c.route}",`));
        assert.equal(leadSourceGroup(c.route), sample.group);
        for (const file of [['.github', 'workflows', 'ci.yml'], ['CONTRIBUTING.md'], ['.claude', 'skills', 'prodisser-visual-style', 'scripts', 'sync-check.sh']]) {
          assert.ok(read(...file).includes(`${c.design}:${c.design}:${c.route}`), file.join('/'));
        }
        assert.ok(leadSchema.safeParse({ source: c.route, form: 'request', contactKind: 'email', contact: 'a@example.org', consent: true }).success);
      });
    });
  }

  it('схема отклоняет источник, которого нет в перечне', () => {
    assert.equal(leadSchema.safeParse({ source: 'normokontrol-2', form: 'request', contactKind: 'email', contact: 'a@example.org', consent: true }).success, false);
  });
});
