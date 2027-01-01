/**
 * Своя форма заявки на посадочных услуг (решение Р-1046; аудит конверсии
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
  StartPage: { group: 'landing', thanks: 'Заявка принята.' },
} as const;

/**
 * Страницы со своей формой (С-01): 11 посадочных — форма разводящей страницы
 * своего направления (ответ владельца на В-6 30.11.2026: «Форма своего
 * направления»); «Контакты» и «Инструменты» — нижняя форма главной без
 * скрытого поля направления. Заголовок окна (`data-pd-rq-title`) — у
 * посадочных; у двух служебных страниц — h2 раздела.
 */
const LANDING_FORMS = [
  { design: 'CandidatePage', route: 'kandidatskaya-dissertaciya', sample: 'MainPage', title: 'Заявка: кандидатская диссертация' },
  { design: 'ArticlePage', route: 'statya-vak', sample: 'MainPage', title: `Заявка: статья в${NB}журнал ВАК` },
  { design: 'NormPage', route: 'normokontrol', sample: 'MainPage', title: 'Заявка: нормоконтроль диссертации' },
  { design: 'PredefensePage', route: 'predzashchita-dissertacii', sample: 'MainPage', title: 'Заявка: предзащита диссертации' },
  { design: 'ExpertisePage', route: 'ekspertiza-dissertacii', sample: 'MainPage', title: 'Заявка: экспертиза диссертации' },
  { design: 'MasterPage', route: 'magisterskaya-dissertaciya', sample: 'StudentsPage', title: 'Заявка: магистерская диссертация' },
  { design: 'DefensePage', route: 'zashchita-diploma', sample: 'StudentsPage', title: 'Заявка: защита диплома' },
  { design: 'RemarksPage', route: 'zamechaniya-k-diplomu', sample: 'StudentsPage', title: `Заявка: замечания к${NB}диплому` },
  { design: 'NiokrPage', route: 'niokr', sample: 'BusinessPage', title: `Заявка: НИОКР по${NB}договору` },
  { design: 'PatentPage', route: 'patent', sample: 'BusinessPage', title: 'Заявка: патентный поиск' },
  { design: 'GrantPage', route: 'grant', sample: 'BusinessPage', title: 'Заявка: грант' },
  { design: 'ContactsPage', route: 'contacts', sample: 'StartPage', title: null },
  { design: 'ToolsPage', route: 'tools', sample: 'StartPage', title: null },
  { design: 'CheckPage', route: 'proverka-oformleniya', sample: 'StartPage', title: null },
] as const;

/** Скрытое поле направления формы главной на служебные страницы не переносится (карточек направлений там нет). */
const DIRECTION = '<input type="hidden" name="direction" value="{{ direction }}">\n';

/** Раздел `#request` макета: от открывающего тега до `</section>`. */
function requestSection(html: string): string {
  const start = html.indexOf('<section id="request"');
  assert.ok(start >= 0, 'нет раздела id="request"');
  return html.slice(start, html.indexOf('</section>', start) + '</section>'.length);
}

/** Форма раздела и благодарность при ней: у главной блок «Заявка принята» стоит сразу за формой. */
function onlyForm(section: string): string {
  const forms = section.match(/<form[\s\S]*?<\/form>(?:\n<sc-if value="\{\{ sent\w* \}\}"[\s\S]*?<\/sc-if>)?/gu) ?? [];
  assert.equal(forms.length, 1, `форм в разделе заявки: ${forms.length}`);
  return forms[0]!.replace(DIRECTION, '');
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

describe('своя форма заявки на посадочных (Р-1046)', () => {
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
        // На «Инструментах» вторая форма — оформитель списка (addEntry), она ничего не отправляет.
        assert.equal((design.match(/<form /gu) ?? []).length, c.design === 'ToolsPage' ? 2 : 1);
        if (c.title === null) {
          assert.match(section, /^<section id="request" aria-labelledby="[a-z]+-[a-z]+"/u);
          assert.doesNotMatch(design, /data-pd-rq-title/u);
          return;
        }
        assert.match(section, new RegExp(`^<section id="request" data-pd-rq-title="${c.title}" aria-labelledby="[a-z]+-more" class="sv-more"`, 'u'));
        assert.ok(tsx.includes(`data-pd-rq-title="${c.title}"`));
        // Заголовок окна короткий: пробный «Заявка: кандидатская диссертация» (32 знака) — две строки на 360 px.
        assert.ok(c.title.length <= 34, c.title);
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
        assert.match(form.slice(0, form.indexOf('</form>')), /<sc-if value="\{\{ error \}\}"[^>]*>\n<div role="alert"/u);
        assert.ok(tsx.includes(`"submit": ${JSON.stringify(sample.thanks)}`));
      });

      it('кнопка первого экрана — к форме страницы с меткой окна; на разводящую страницу ссылок-заявок нет', () => {
        assert.doesNotMatch(design.replace(/<!--[\s\S]*?-->/gu, ''), /\.html#request"/u);
        if (c.title === null) return;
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
