// @ts-nocheck — логика перенесена из макета дословно и правится только в макете.
'use client';
// Сгенерировано из CheckPage.dc.html через tools/dc-to-tsx.mjs.
// Правки вносятся в макет и переносятся заново, а не здесь.
import React from 'react';
import { submitLead } from '../../lib/submit-lead';
import PhotoSlot from '../PhotoSlot';
import ConsultTime from '../ConsultTime';
import { ABOVE_THE_FOLD } from '../photos';

/** Текст благодарности по обработчику формы заявки — из макета (Р-406). */
const LEAD_THANKS: Record<string, string> = {
  "submit": "Заявка принята."
};

const css = `

/* Токены палитры. Значения здесь, а не в каждом объявлении: страница
   держит около 1700 упоминаний цвета, и смена одного оттенка иначе
   означает правку в сотнях мест. Роли токенов — docs/DESIGN-SYSTEM.md,
   раздел 2. Цвета внутри атрибутов SVG остаются литералами: var() в
   презентационном атрибуте не работает. */
:root{--pd-ink:#14161C;--pd-ink-secondary:#3D4450;--pd-ink-muted:#5C6474;--pd-ink-inverse:#FFFFFF;--pd-border:#E3E7EC;--pd-divider:#EFF1F4;--pd-surface-quiet:#F6F7F9;--pd-edge-neutral:#C4CAD4;--pd-accent:#14417A;--pd-accent-press:#0F3260;--pd-accent-deep:#0D2B52;--pd-accent-mark:#D8E4F3;--pd-accent-edge:#B4C9E5;--pd-accent-tint:#ECF1F8;--pd-button-hover:#262A33;--pd-accent-hover:#0A2145;--pd-accent-active:#081A38;--pd-ok-bg:#E6F9F1;--pd-ok-ink:#0E4E3C;--pd-err-bg:#FAE7E5;--pd-err-border:#F0C9C3;--pd-err-ink:#8E2C22;--pd-ok-border:#C5EEDD;--pd-accent-soft:#2A63B4;--pd-art-line:#E5EBF2;--pd-art-mark:#D3DEEC;--pd-art-dot:#D8DEE6}
body{margin:0;background:var(--pd-ink-inverse)}h1,h2,h3{text-wrap:balance}p,li{text-wrap:pretty}a{color:var(--pd-accent);text-decoration:none}a:hover{color:var(--pd-accent-press)}*:focus-visible{outline:2px solid var(--pd-accent);outline-offset:2px}.pd-skip{position:absolute;left:-9999px;top:0;z-index:9;box-sizing:border-box;min-height:44px;display:flex;align-items:center;background:var(--pd-ink);color:var(--pd-ink-inverse);padding:12px 20px;border-radius:0 0 10px 0;font-size:14px;font-weight:600}.pd-skip:focus{left:0;color:var(--pd-ink-inverse)}.doc-layout{display:grid;grid-template-columns:minmax(0,260px) minmax(0,1fr);gap:48px;align-items:start}.doc-toc{position:sticky;top:24px}.doc-toc-btn{display:none}.doc-toc-list{display:flex;flex-direction:column}.doc-toc-list[hidden]{display:none}
@media (max-width:1024px){.doc-layout{grid-template-columns:minmax(0,220px) minmax(0,1fr);gap:32px}}
@media (max-width:768px){.doc-layout{grid-template-columns:minmax(0,1fr)}.doc-toc{position:static}.doc-toc-btn{display:flex}}
.ck-grid{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:24px;align-items:start}.ck-side{position:sticky;top:24px}.ck-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}.ck-file{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.ck-drop{transition:border-color 180ms cubic-bezier(.2,0,.2,1),background 180ms cubic-bezier(.2,0,.2,1)}.ck-file:focus-visible+.ck-drop{outline:2px solid var(--pd-accent);outline-offset:2px}.ck-ok summary{cursor:pointer}
@media (max-width:900px){.ck-grid,.ck-two{grid-template-columns:minmax(0,1fr)}.ck-side{position:static}}
@media (max-width:640px){.ck-kinds{border-radius:14px!important}}
@media (max-width:480px){.doc-pad{padding-left:20px!important;padding-right:20px!important}}
@media (max-width:430px){.doc-mark{font-size:22px!important}}
@media print{.doc-toc-list[hidden]{display:flex!important}.doc-toc,.doc-head,.doc-foot,.pd-skip{display:none!important}.doc-layout{grid-template-columns:minmax(0,1fr)!important;gap:0!important}body{background:var(--pd-ink-inverse)}main{max-width:none!important;padding:0!important}h1{font-size:20pt}h2{font-size:13pt;page-break-after:avoid}p,li{font-size:11pt;line-height:1.5}.doc-print{display:block!important}}.doc-print{display:none}
/* Отправка идёт — кнопка это показывает. Инлайновый фон сильнее класса,
   поэтому приглушение объявлено важным. */
button[disabled]{opacity:.7!important;cursor:progress!important}
input::placeholder,textarea::placeholder{color:var(--pd-ink-muted);opacity:1}
/* Подтверждение и ошибка появляются плавно, а не возникают рывком.
   Правило срабатывает при вставке элемента, поэтому блоки, которые уже
   на странице, ничего не переигрывают при обновлении содержимого. */
@keyframes pd-appear{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
[role="status"],[role="alert"]{animation:pd-appear 220ms cubic-bezier(.2,0,.2,1)}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
/* Р-995: завершающий раздел — текст слева, справа два входа по направлениям и кнопка; до 900 px — одной колонкой. Вход — карточка-ссылка Р-791: белая, рамка, радиус 10, тень уровня 2, подъём под курсором (Р-628), при уменьшенном движении на месте. */
.ck-more{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
@media (max-width:900px){.ck-more{grid-template-columns:minmax(0,1fr)}}
.ck-route{display:grid;grid-template-columns:28px minmax(0,1fr) 18px;column-gap:14px;align-items:center;box-sizing:border-box;min-height:44px;padding:8px 14px;background:var(--pd-ink-inverse);border:1px solid var(--pd-border);border-radius:10px;text-decoration:none;box-shadow:0 6px 14px rgba(20,22,28,.06),0 1px 2px rgba(20,22,28,.05)}
@media (max-width:480px){.ck-route{padding-left:12px;padding-right:12px}}
.pd-lift{transition:transform 220ms cubic-bezier(.2,0,.2,1),box-shadow 220ms cubic-bezier(.2,0,.2,1)}
.pd-lift:hover,.pd-lift:focus-visible{transform:translateY(-5px)!important;box-shadow:0 10px 20px rgba(20,22,28,.09)!important}
@media (prefers-reduced-motion:reduce){html .pd-lift{transition:none!important}html .pd-lift:hover,html .pd-lift:focus-visible{transform:none!important}}
/* Форма заявки (Р-1046) — копия нижней формы главной; до 768 px блок отметок — на всю строку, как на главной. */
@media (max-width:768px){.pd-bform>div:not([role]){flex:1 1 100%}}
.pd-topline{position:relative;z-index:5;box-sizing:border-box;max-width:1220px;min-height:44px;margin:0 auto;padding:0 30px;display:flex;align-items:center;justify-content:flex-end;gap:20px;font-family:'Inter','Helvetica Neue',Arial,sans-serif;font-size:14px;line-height:1.4;color:var(--pd-ink-muted)}.pd-topline a{display:inline-flex;align-items:center;min-height:44px;font-weight:600;color:var(--pd-ink);text-decoration:none;white-space:nowrap;transition:color 180ms cubic-bezier(.2,0,.2,1)}.pd-topline a:hover{color:var(--pd-accent)}.pd-topline+header{padding-top:4px!important}@media (max-width:560px){.pd-topline{justify-content:space-between}.pd-topline-hours{display:none}}@media (max-width:480px){.pd-topline{padding:0 20px}}@media print{.pd-topline{display:none}}
@media (max-width:430px){header.doc-head{gap:8px!important}header.doc-head .pd-cabinet{padding:0 8px!important;margin-right:-8px;font-size:14px!important}}

.x1:hover{background:rgba(216,228,243,.62) !important}
.x2:active{background:rgba(216,228,243,.84) !important}
.x3:hover{border-color:var(--pd-ink) !important}
.x4:active{transform:scale(.97) !important}
.x5:hover{background:var(--pd-button-hover) !important}
.x6:hover{background:var(--pd-ink-inverse) !important;color:var(--pd-ink) !important}
.x7:hover{border-color:var(--pd-accent) !important}
.x8:hover{background:var(--pd-surface-quiet) !important;color:var(--pd-ink) !important}
.x9:focus-visible{border-color:var(--pd-accent) !important;box-shadow:0 0 0 3px rgba(20,65,122,.16) !important}
.xa:hover{color:var(--pd-accent-press) !important}
.xb:hover{color:var(--pd-accent) !important}
.xc:hover{color:var(--pd-ink-secondary) !important}
.xd:hover{border-color:var(--pd-accent) !important;background:var(--pd-surface-quiet) !important}
.xe:active{transform:scale(.94) !important}
`;

class CheckPageView extends React.Component<any, any> {
state = { kind: 0, phase: 'idle', fileName: '', report: null, error: '', drag: false, copied: false, copyFail: false, contact: 0, sent: false };

  /* Проверка оформления .docx (Р-1101). Разбор — app/src/lib/docx-check.ts:
     он загружается вместе со страницей, поэтому после открытия страницы
     проверка работает и без сети. Файл читается в браузере и никуда не
     отправляется. Обработчики названы не submit*: перенос оборачивает
     submit* в отправку заявки. */
  componentDidMount(){
    document.documentElement.lang = 'ru';
    this.load().catch(() => {});
  }

  load(){
    if (!this.lib) {
      this.lib = import('../../lib/docx-check');
      this.lib.catch(() => { this.lib = null; });
    }
    return this.lib;
  }

  errorText(code){
    return {
      old: 'Это файл .doc или документ с паролем. Снимите пароль, сохраните файл в Word как .docx и выберите его снова.',
      size: 'Файл слишком большой для проверки в браузере. Сожмите изображения в Word и выберите его снова.',
      browser: 'Этот браузер не умеет распаковывать .docx. Обновите его или откройте страницу в другом браузере.',
      empty: 'В файле нет текста.',
      load: 'Не удалось загрузить проверку. Обновите страницу и выберите файл снова.',
    }[code] || 'Файл не читается как .docx. Откройте его в Word, сохраните заново и выберите снова.';
  }

  async check(file){
    if (!file) return;
    const turn = this.turn = (this.turn || 0) + 1;
    this.model = null;
    this.setState({ phase: 'busy', fileName: file.name, report: null, error: '', copied: false, copyFail: false });
    let lib = null;
    try {
      lib = await this.load();
      if (file.size > lib.MAX_FILE_BYTES) throw new lib.DocxError('size');
      const model = await lib.parseDocx(await file.arrayBuffer());
      if (turn !== this.turn) return;
      this.model = model;
      this.setState((s) => ({ phase: 'done', report: lib.checkModel(model, s.kind === 0 ? 'vkr' : 'diss') }));
    } catch (err) {
      if (turn !== this.turn) return;
      this.setState({ phase: 'error', error: this.errorText(lib ? err && err.code : 'load') });
    }
  }

  async pickKind(kind){
    this.setState({ kind, copied: false, copyFail: false });
    if (!this.model) return;
    const lib = await this.load();
    this.setState((s) => (this.model ? { report: lib.checkModel(this.model, s.kind === 0 ? 'vkr' : 'diss') } : {}));
  }

  plural(n, one, few, many){
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  }

  renderVals(){
    const { kind, phase, report, fileName, drag } = this.state;
    const rows = ((report && report.checks) || []).map((c) => ({
      ...c,
      label: c.status === 'fail' ? 'Расходится' : 'Проверьте',
      clause: c.clause.charAt(0).toUpperCase() + c.clause.slice(1),
      hasExamples: c.examples.length > 0,
      where: c.examples.map((e) => `«${e}»`).join(', '),
    }));
    const fails = rows.filter((c) => c.status === 'fail');
    const notes = rows.filter((c) => c.status === 'note');
    const passed = rows.filter((c) => c.status === 'ok');
    const total = `${rows.length} ${this.plural(rows.length, 'параметр', 'параметра', 'параметров')}`;
    const code = kind === 0 ? 'ГОСТ 7.32-2017' : 'ГОСТ Р 7.0.11-2011';
    const summary = phase === 'busy' ? 'Читаем файл…'
      : phase === 'error' ? 'Проверка не выполнена'
      : report ? `${code}, проверено ${total}. ${fails.length ? `Расхождений: ${fails.length}` : 'Расхождений не найдено'}${notes.length ? `, проверить вручную: ${notes.length}` : ''}.`
      : 'Появятся после выбора файла';
    return {
      // Форма заявки (Р-1046) — копия нижней формы главной: поля, порядок и отметки согласия те же,
      // без скрытого поля направления; источник — эта страница.
      contactTabs: ['E-mail', 'Телефон'].map((label, i) => ({
        label, active: i === this.state.contact, inactive: i !== this.state.contact,
        pick: () => this.setState({ contact: i })
      })),
      contactType: this.state.contact === 0 ? 'email' : 'tel',
      contactAuto: this.state.contact === 0 ? 'email' : 'tel',
      contactPlaceholder: this.state.contact === 0 ? 'Ваш e-mail' : 'Ваш телефон',
      sent: this.state.sent,
      submit: e => { e.preventDefault(); this.setState({ sent: true }, () => { const el = document.querySelector('[data-sent="request"]'); if (el) el.focus(); }); },
      kinds: ['Диплом, ВКР', 'Диссертация'].map((label, i) => ({
        label, active: i === kind, inactive: i !== kind, pick: () => this.pickKind(i),
      })),
      standardText: `Сверяем с ${code}.`,
      pickLabel: fileName ? 'Выбрать другой файл' : 'Выбрать файл',
      fileText: fileName || 'или перетащите его сюда',
      dropEdge: drag ? 'var(--pd-accent)' : 'var(--pd-edge-neutral)',
      dropBack: drag ? 'var(--pd-accent-tint)' : 'var(--pd-surface-quiet)',
      pickFile: (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; this.check(f); },
      dragOver: (e) => { e.preventDefault(); if (!drag) this.setState({ drag: true }); },
      dragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) this.setState({ drag: false }); },
      drop: (e) => { e.preventDefault(); this.setState({ drag: false }); this.check(e.dataTransfer.files[0]); },
      summary,
      idle: phase === 'idle',
      problem: this.state.error,
      hasReport: !!report,
      hasIssues: fails.length + notes.length > 0,
      noIssues: fails.length + notes.length === 0,
      fails,
      notes,
      passed,
      hasPassed: passed.length > 0,
      passedText: `Совпадает: ${passed.length}`,
      copyReport: async () => {
        try {
          const lib = await this.load();
          await navigator.clipboard.writeText(lib.reportText(report));
          this.setState({ copied: true, copyFail: false });
        } catch (err) { this.setState({ copied: false, copyFail: true }); }
      },
      copied: this.state.copied,
      copyFail: this.state.copyFail,
    };
  }

  /**
   * Обработчик отправки из макета только поднимал флаг «отправлено».
   * Здесь он оборачивается: заявка уходит на сервер, и только успешный
   * ответ переводит форму в состояние успеха.
   */
  private wrapSubmit(key: string, original: any) {
    return async (e: any) => {
      const form: HTMLFormElement = e.currentTarget;
      const errKey = 'error' + key.slice('submit'.length);
      this.setState((s: any) => ({ __ui: { ...(s.__ui ?? {}), [errKey]: null, pending: true } }));
      const outcome = await submitLead(e, "proverka-oformleniya", key.slice('submit'.length).toLowerCase() || 'request');
      if (outcome.ok) {
        this.setState((s: any) => ({ __ui: { ...(s.__ui ?? {}), pending: false } }));
        // Заявка: благодарность всплывает поверх страницы, форма уже
        // очищена (components/LeadThanks.tsx, Р-406). Прочее — как в макете.
        const thanks = LEAD_THANKS[key];
        if (thanks && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('pd:lead-sent', { detail: { text: thanks, form } }));
          return;
        }
        if (typeof original === 'function') original({ preventDefault() {}, currentTarget: form });
        return;
      }
      this.setState((s: any) => ({
        __ui: { ...(s.__ui ?? {}), pending: false, [errKey]: outcome.message || null },
      }));
    };
  }

  render() {
    const base: any = this.renderVals ? this.renderVals() : {};
    // состояния отправки живут рядом со значениями макета, а не внутри него
    const v: any = { ...base, ...(this.state?.__ui ?? {}) };
    for (const k of Object.keys(base)) {
      if (k.startsWith('submit') && typeof base[k] === 'function') v[k] = this.wrapSubmit(k, base[k]);
    }
    // До оживления страницы обработчика отправки ещё нет: кнопка выключена,
    // и Enter форму не отправляет — заявка не уходит мимо сервера (Р-508).
    if (this.state?.__live !== true) v.pending = true;
    const {
      contactAuto,
      contactPlaceholder,
      contactTabs,
      contactType,
      copied,
      copyFail,
      copyReport,
      dragLeave,
      dragOver,
      drop,
      dropBack,
      dropEdge,
      error,
      fails,
      fileText,
      hasIssues,
      hasPassed,
      hasReport,
      idle,
      kinds,
      noIssues,
      notes,
      passed,
      passedText,
      pending,
      pickFile,
      pickLabel,
      problem,
      sent,
      standardText,
      submit,
      summary,
    } = v;
    return (
      <>
        <style dangerouslySetInnerHTML={{ __html: css }} />
        <div style={{ position: "relative", background: "var(--pd-ink-inverse)", color: "var(--pd-ink)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", WebkitFontSmoothing: "antialiased" }}><a className="pd-skip" href="#main">Перейти к содержанию</a><nav className="pd-topline" aria-label="Телефон и Telegram"><span className="pd-topline-hours">Пн—Пт 10:00—19:00</span><a href="tel:+74954564323">+7 495 456 43 23</a><a href="https://t.me/PavelKlemmer" target="_blank" rel="noopener noreferrer">Написать в Telegram</a></nav><header className="doc-head doc-pad" style={{ maxWidth: "1220px", margin: "0 auto", padding: "24px 30px 0", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "24px", flexWrap: "wrap" }}><a className="doc-mark x1 x2" href="/" aria-label="ProDisser — на главную" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", padding: "6px 10px", margin: "-6px -10px", borderRadius: "10px", fontFamily: "'Literata',Georgia,'Times New Roman',serif", fontSize: "27px", lineHeight: "1.24", fontWeight: "600", letterSpacing: ".005em", transition: "background 180ms cubic-bezier(.2,0,.2,1)" }}><span style={{ color: "var(--pd-accent)" }}>PRO</span><span style={{ color: "var(--pd-ink)" }}>DISSER</span></a><a className="pd-cabinet x3 x4" href="/cabinet" style={{ appearance: "none", cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: "44px", background: "transparent", border: "1px solid transparent", color: "var(--pd-ink)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "15px", fontWeight: "600", padding: "0 22px", borderRadius: "999px", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),color 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}>Личный кабинет</a></header><main className="doc-pad" id="main" style={{ maxWidth: "1220px", margin: "0 auto", padding: "clamp(56px,7vw,96px) 30px 0" }}><div style={{ maxWidth: "66ch" }}><span style={{ display: "block", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "12px", lineHeight: "1.4", letterSpacing: ".06em", textTransform: "uppercase", color: "var(--pd-ink-muted)" }}>Инструменты · бесплатно</span><h1 style={{ margin: "12px 0 0", fontFamily: "'Literata',Georgia,'Times New Roman',serif", fontSize: "clamp(28px,3vw,40px)", lineHeight: "1.24", fontWeight: "500", letterSpacing: "-.015em", color: "var(--pd-ink)" }}>Проверка файла Word <span style={{ background: "var(--pd-accent-mark)", borderRadius: "6px", padding: "2px 0", boxShadow: "-.1em 0 0 var(--pd-accent-mark),.1em 0 0 var(--pd-accent-mark)", mixBlendMode: "multiply", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone", whiteSpace: "nowrap" }}><span style={{ position: "relative" }}>по ГОСТ</span></span></h1><p style={{ margin: "20px 0 0", fontSize: "16px", lineHeight: "1.6", color: "var(--pd-ink-secondary)" }}>Выберите стандарт и файл .docx. Страница сверит поля, шрифт, интервал, отступ, номера страниц, таблиц и рисунков и покажет, где оформление расходится с требованиями.</p><p style={{ margin: "12px 0 0", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)" }}>Файл не покидает ваш компьютер: разбор идёт в браузере, файл никуда не отправляется и не сохраняется.</p></div><div className="ck-grid" style={{ marginTop: "40px" }}><section className="ck-side" aria-labelledby="ck-new" style={{ background: "var(--pd-ink-inverse)", border: "1px solid var(--pd-border)", borderRadius: "14px", padding: "26px 28px 28px", boxShadow: "0 6px 14px rgba(20,22,28,.06),0 1px 2px rgba(20,22,28,.05)", display: "flex", flexDirection: "column", gap: "20px", minWidth: "0" }}><h2 id="ck-new" style={{ margin: "0", fontFamily: "'Literata',Georgia,'Times New Roman',serif", fontSize: "22px", lineHeight: "1.4", fontWeight: "500", letterSpacing: "-.012em", color: "var(--pd-ink)" }}>Стандарт и файл</h2><div className="ck-kinds" role="group" aria-label="Вид работы" style={{ display: "inline-flex", flexWrap: "wrap", gap: "4px", padding: "4px", background: "var(--pd-surface-quiet)", border: "1px solid var(--pd-border)", borderRadius: "999px", alignSelf: "flex-start", maxWidth: "100%" }}>{(kinds ?? []).map((c: any, _i0: number) => (<React.Fragment key={_i0}>{c.active ? (<><button className="x5 x4" type="button" aria-pressed="true" onClick={c.pick} style={{ appearance: "none", border: "0", cursor: "pointer", background: "var(--pd-ink)", color: "var(--pd-ink-inverse)", borderRadius: "999px", padding: "0 20px", minHeight: "44px", display: "inline-flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "14px", lineHeight: "1.5", fontWeight: "600", transition: "background 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}>{c.label}</button></>) : null}{c.inactive ? (<><button className="x6 x4" type="button" aria-pressed="false" onClick={c.pick} style={{ appearance: "none", border: "0", cursor: "pointer", background: "transparent", color: "var(--pd-ink-muted)", borderRadius: "999px", padding: "0 20px", minHeight: "44px", display: "inline-flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "14px", lineHeight: "1.5", fontWeight: "600", transition: "background 180ms cubic-bezier(.2,0,.2,1),color 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}>{c.label}</button></>) : null}</React.Fragment>))}</div><p style={{ margin: "0", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)" }}>{standardText}</p><div style={{ position: "relative" }} onDragOver={dragOver} onDragLeave={dragLeave} onDrop={drop}><input className="ck-file" id="ck-file" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" aria-describedby="ck-hint" onChange={pickFile} /><label className="ck-drop x7" htmlFor="ck-file" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "12px", boxSizing: "border-box", minHeight: "168px", padding: "20px", border: `1px dashed ${dropEdge}`, borderRadius: "10px", background: dropBack, textAlign: "center", cursor: "pointer" }}><span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: "44px", background: "var(--pd-ink)", color: "var(--pd-ink-inverse)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "15px", fontWeight: "600", padding: "0 28px", borderRadius: "999px" }}>{pickLabel}</span><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)", overflowWrap: "anywhere" }}>{fileText}</span></label></div><p id="ck-hint" style={{ margin: "0", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)" }}>Формат .docx, до 60 МБ. Файл .doc сначала сохраните в Word как .docx.</p></section><section className="ym-hide-content" aria-labelledby="ck-result" style={{ background: "var(--pd-ink-inverse)", border: "1px solid var(--pd-border)", borderRadius: "14px", padding: "26px 28px 28px", boxShadow: "0 6px 14px rgba(20,22,28,.06),0 1px 2px rgba(20,22,28,.05)", display: "flex", flexDirection: "column", gap: "20px", minWidth: "0" }}><div style={{ display: "flex", flexDirection: "column", gap: "6px" }}><h2 id="ck-result" style={{ margin: "0", fontFamily: "'Literata',Georgia,'Times New Roman',serif", fontSize: "22px", lineHeight: "1.4", fontWeight: "500", letterSpacing: "-.012em", color: "var(--pd-ink)" }}>Замечания</h2><p aria-live="polite" style={{ margin: "0", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)" }}>{summary}</p></div>{idle ? (<><p style={{ margin: "0", padding: "18px 20px", borderRadius: "10px", background: "var(--pd-surface-quiet)", fontSize: "14px", lineHeight: "1.6", color: "var(--pd-ink-secondary)" }}>У каждого замечания будет три строки: что стоит в файле, что требует стандарт с номером пункта и начало абзаца, по которому место находится поиском в Word.</p></>) : null}{problem ? (<><p role="alert" style={{ margin: "0", padding: "12px 16px", borderRadius: "10px", background: "var(--pd-err-bg)", border: "1px solid var(--pd-err-border)", color: "var(--pd-err-ink)", fontSize: "14px", lineHeight: "1.5" }}>{problem}</p></>) : null}{hasReport ? (<>{hasIssues ? (<><ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column" }}>{(fails ?? []).map((c: any, _i0: number) => (<React.Fragment key={_i0}><li style={{ display: "flex", flexDirection: "column", gap: "6px", padding: "16px 0", borderTop: "1px solid var(--pd-divider)" }}><span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}><span style={{ fontSize: "15px", lineHeight: "1.4", fontWeight: "600", color: "var(--pd-ink)" }}>{c.title}</span><span style={{ fontSize: "12px", lineHeight: "1.5", fontWeight: "600", padding: "2px 10px", borderRadius: "999px", background: "var(--pd-err-bg)", color: "var(--pd-err-ink)" }}>{c.label}</span></span><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink)", overflowWrap: "anywhere" }}>В файле: {c.found}</span><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)" }}>{c.clause}: {c.required}</span>{c.hasExamples ? (<><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)", overflowWrap: "anywhere" }}>Где искать: {c.where}</span></>) : null}</li></React.Fragment>))}{(notes ?? []).map((c: any, _i0: number) => (<React.Fragment key={_i0}><li style={{ display: "flex", flexDirection: "column", gap: "6px", padding: "16px 0", borderTop: "1px solid var(--pd-divider)" }}><span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}><span style={{ fontSize: "15px", lineHeight: "1.4", fontWeight: "600", color: "var(--pd-ink)" }}>{c.title}</span><span style={{ fontSize: "12px", lineHeight: "1.5", fontWeight: "600", padding: "2px 10px", borderRadius: "999px", background: "var(--pd-accent-tint)", color: "var(--pd-accent)" }}>{c.label}</span></span><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink)", overflowWrap: "anywhere" }}>В файле: {c.found}</span><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)" }}>{c.clause}: {c.required}</span>{c.hasExamples ? (<><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)", overflowWrap: "anywhere" }}>Где искать: {c.where}</span></>) : null}</li></React.Fragment>))}</ul></>) : null}{hasPassed ? (<><details className="ck-ok" open={noIssues} style={{ borderTop: "1px solid var(--pd-divider)" }}><summary style={{ minHeight: "44px", boxSizing: "border-box", padding: "12px 0", fontSize: "15px", lineHeight: "1.4", fontWeight: "600", color: "var(--pd-ink)" }}>{passedText}</summary><ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column" }}>{(passed ?? []).map((c: any, _i0: number) => (<React.Fragment key={_i0}><li style={{ display: "grid", gridTemplateColumns: "16px minmax(0,1fr)", gap: "10px", padding: "8px 0", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)" }}><span aria-hidden="true" style={{ width: "16px", height: "16px", marginTop: "3px", background: "var(--pd-ok-ink)", WebkitMask: "url('./assets/icons/check.svg') center/contain no-repeat", mask: "url('./assets/icons/check.svg') center/contain no-repeat" }}></span><span>{c.title}: {c.found}</span></li></React.Fragment>))}</ul></details></>) : null}{hasIssues ? (<><div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}><button className="x5 x4" type="button" onClick={copyReport} style={{ appearance: "none", border: "0", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: "44px", background: "var(--pd-ink)", color: "var(--pd-ink-inverse)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "15px", fontWeight: "600", padding: "0 28px", borderRadius: "999px", transition: "background 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}>Скопировать замечания</button></div></>) : null}{copied ? (<><p role="status" style={{ margin: "0", padding: "12px 16px", borderRadius: "10px", background: "var(--pd-ok-bg)", border: "1px solid var(--pd-ok-border)", color: "var(--pd-ok-ink)", fontSize: "14px", lineHeight: "1.5" }}>Замечания скопированы.</p></>) : null}{copyFail ? (<><p role="alert" style={{ margin: "0", padding: "12px 16px", borderRadius: "10px", background: "var(--pd-err-bg)", border: "1px solid var(--pd-err-border)", color: "var(--pd-err-ink)", fontSize: "14px", lineHeight: "1.5" }}>Браузер не дал скопировать автоматически. Выделите замечания и скопируйте их вручную.</p></>) : null}</>) : null}</section></div><section aria-labelledby="ck-rules" style={{ marginTop: "clamp(56px,6vw,88px)", display: "flex", flexDirection: "column", gap: "20px" }}><div style={{ display: "flex", flexDirection: "column", gap: "12px", maxWidth: "66ch" }}><span style={{ display: "block", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "12px", lineHeight: "1.4", letterSpacing: ".06em", textTransform: "uppercase", color: "var(--pd-ink-muted)" }}>Требования</span><h2 id="ck-rules" style={{ margin: "0", fontFamily: "'Literata',Georgia,'Times New Roman',serif", fontSize: "clamp(26px,2.4vw,34px)", lineHeight: "1.24", fontWeight: "500", letterSpacing: "-.012em", color: "var(--pd-ink)" }}>С чем сверяется файл</h2><p style={{ margin: "0", fontSize: "14px", lineHeight: "1.6", color: "var(--pd-ink-secondary)" }}>Вузы и диссертационные советы уточняют ГОСТ своими правилами. Если методичка расходится со стандартом, следуйте методичке.</p></div><div className="ck-two"><div style={{ background: "var(--pd-ink-inverse)", border: "1px solid var(--pd-border)", boxShadow: "0 6px 14px rgba(20,22,28,.06),0 1px 2px rgba(20,22,28,.05)", borderRadius: "14px", padding: "18px 20px 20px", display: "flex", flexDirection: "column", gap: "12px", minWidth: "0" }}><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "14px" }}><h3 style={{ flex: "1 1 auto", minWidth: "0", margin: "0", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "17px", lineHeight: "1.4", fontWeight: "600", color: "var(--pd-ink)" }}>ГОСТ 7.32-2017</h3><img src="./assets/art/pd-3d-books.webp" alt="" aria-hidden="true" width="64" height="64" loading="lazy" decoding="async" style={{ display: "block", width: "64px", height: "64px", flex: "0 0 64px", objectFit: "contain" }} /></div><p style={{ margin: "0", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)" }}>Стандарт отчёта о НИР. Вузы берут его за основу требований к дипломам и ВКР.</p><ul style={{ listStyle: "none", margin: "0", padding: "0" }}><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Поля</span><span style={{ color: "var(--pd-ink)" }}>левое 30, правое 15, верхнее и нижнее 20 мм</span></li><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Шрифт</span><span style={{ color: "var(--pd-ink)" }}>не менее 12 пт, чёрный; рекомендован Times New Roman</span></li><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Интервал</span><span style={{ color: "var(--pd-ink)" }}>полуторный</span></li><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Абзацный отступ</span><span style={{ color: "var(--pd-ink)" }}>1,25 см, одинаковый по всему тексту</span></li><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Номер страницы</span><span style={{ color: "var(--pd-ink)" }}>внизу по центру, на титульном листе не ставится</span></li><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Таблица</span><span style={{ color: "var(--pd-ink)" }}>подпись над таблицей слева: <span style={{ whiteSpace: "nowrap" }}>«Таблица 1 — Название»</span></span></li><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Рисунок</span><span style={{ color: "var(--pd-ink)" }}>подпись под рисунком по центру: <span style={{ whiteSpace: "nowrap" }}>«Рисунок 1 — Название»</span></span></li></ul></div><div style={{ background: "var(--pd-ink-inverse)", border: "1px solid var(--pd-border)", boxShadow: "0 6px 14px rgba(20,22,28,.06),0 1px 2px rgba(20,22,28,.05)", borderRadius: "14px", padding: "18px 20px 20px", display: "flex", flexDirection: "column", gap: "12px", minWidth: "0" }}><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "14px" }}><h3 style={{ flex: "1 1 auto", minWidth: "0", margin: "0", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "17px", lineHeight: "1.4", fontWeight: "600", color: "var(--pd-ink)" }}>ГОСТ Р 7.0.11-2011</h3><img src="./assets/art/pd-3d-degree.webp" alt="" aria-hidden="true" width="64" height="64" loading="lazy" decoding="async" style={{ display: "block", width: "64px", height: "64px", flex: "0 0 64px", objectFit: "contain" }} /></div><p style={{ margin: "0", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)" }}>Стандарт диссертации и автореферата. Проверяется текст диссертации, не автореферат.</p><ul style={{ listStyle: "none", margin: "0", padding: "0" }}><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Поля</span><span style={{ color: "var(--pd-ink)" }}>левое 25, правое 10, верхнее и нижнее 20 мм</span></li><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Шрифт</span><span style={{ color: "var(--pd-ink)" }}>12–14 пт; гарнитуру стандарт не задаёт</span></li><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Интервал</span><span style={{ color: "var(--pd-ink)" }}>полуторный</span></li><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Абзацный отступ</span><span style={{ color: "var(--pd-ink)" }}>пять знаков, одинаковый по всему тексту</span></li><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Номер страницы</span><span style={{ color: "var(--pd-ink)" }}>вверху по центру, на титульном листе не ставится</span></li><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Заголовки</span><span style={{ color: "var(--pd-ink)" }}>по центру страницы, без точки в конце</span></li><li style={{ display: "grid", gridTemplateColumns: "minmax(0,.8fr) minmax(0,1.2fr)", gap: "12px", padding: "10px 0", borderTop: "1px solid var(--pd-border)", fontSize: "14px", lineHeight: "1.5" }}><span style={{ color: "var(--pd-ink-muted)" }}>Таблицы и рисунки</span><span style={{ color: "var(--pd-ink)" }}>нумерация сквозная или в пределах главы, ссылка на каждый номер</span></li></ul></div></div></section><section className="ck-two" aria-labelledby="ck-limits" style={{ marginTop: "clamp(56px,6vw,88px)", gap: "20px 40px" }}><div style={{ display: "flex", flexDirection: "column", gap: "12px" }}><span style={{ display: "block", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "12px", lineHeight: "1.4", letterSpacing: ".06em", textTransform: "uppercase", color: "var(--pd-ink-muted)" }}>Границы проверки</span><h2 id="ck-limits" style={{ margin: "0", fontFamily: "'Literata',Georgia,'Times New Roman',serif", fontSize: "clamp(26px,2.4vw,34px)", lineHeight: "1.24", fontWeight: "500", letterSpacing: "-.012em", color: "var(--pd-ink)" }}>Что остаётся проверить вручную</h2><p style={{ margin: "0", fontSize: "14px", lineHeight: "1.6", color: "var(--pd-ink-secondary)", maxWidth: "44ch" }}>Проверка читает параметры, записанные в файле Word. Нормоконтроль кафедры или совета она не заменяет.</p></div><ol style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column" }}><li style={{ display: "grid", gridTemplateColumns: "32px minmax(0,1fr)", gap: "12px", padding: "14px 0", borderTop: "1px solid var(--pd-border)" }}><span style={{ fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "12px", lineHeight: "1.5", letterSpacing: ".05em", color: "var(--pd-accent)", paddingTop: "1px" }}>01</span><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)" }}>Требования методички, если они отличаются от ГОСТ.</span></li><li style={{ display: "grid", gridTemplateColumns: "32px minmax(0,1fr)", gap: "12px", padding: "14px 0", borderTop: "1px solid var(--pd-border)" }}><span style={{ fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "12px", lineHeight: "1.5", letterSpacing: ".05em", color: "var(--pd-accent)", paddingTop: "1px" }}>02</span><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)" }}>Содержание работы, структура разделов и титульный лист.</span></li><li style={{ display: "grid", gridTemplateColumns: "32px minmax(0,1fr)", gap: "12px", padding: "14px 0", borderTop: "1px solid var(--pd-border)" }}><span style={{ fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "12px", lineHeight: "1.5", letterSpacing: ".05em", color: "var(--pd-accent)", paddingTop: "1px" }}>03</span><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)" }}>Оглавление: совпадение названий и номеров страниц с текстом.</span></li><li style={{ display: "grid", gridTemplateColumns: "32px minmax(0,1fr)", gap: "12px", padding: "14px 0", borderTop: "1px solid var(--pd-border)" }}><span style={{ fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "12px", lineHeight: "1.5", letterSpacing: ".05em", color: "var(--pd-accent)", paddingTop: "1px" }}>04</span><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)" }}>Формулы, сноски, приложения и перенос таблиц на следующую страницу.</span></li><li style={{ display: "grid", gridTemplateColumns: "32px minmax(0,1fr)", gap: "12px", padding: "14px 0", borderTop: "1px solid var(--pd-border)" }}><span style={{ fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "12px", lineHeight: "1.5", letterSpacing: ".05em", color: "var(--pd-accent)", paddingTop: "1px" }}>05</span><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)" }}>Список литературы. Состав и порядок элементов записи по ГОСТ Р 7.0.100-2018.</span></li></ol></section><section className="ck-more" id="request" aria-labelledby="ck-more" style={{ marginTop: "clamp(56px,6vw,88px)", scrollMarginTop: "24px", background: "var(--pd-accent-tint)", borderRadius: "14px", padding: "clamp(24px,3vw,36px)", display: "grid", gap: "24px 40px", alignItems: "center" }}><div style={{ display: "flex", flexDirection: "column", gap: "8px", maxWidth: "60ch" }}><span style={{ display: "block", marginBottom: "4px", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "12px", lineHeight: "1.4", letterSpacing: ".06em", textTransform: "uppercase", color: "var(--pd-ink-muted)" }}>Сопровождение</span><h2 id="ck-more" style={{ margin: "0", fontFamily: "'Literata',Georgia,'Times New Roman',serif", fontSize: "clamp(26px,2.4vw,34px)", lineHeight: "1.24", fontWeight: "500", letterSpacing: "-.012em", color: "var(--pd-ink)" }}>Проверим оформление по методичке кафедры или совета</h2><p style={{ margin: "0", fontSize: "14px", lineHeight: "1.6", color: "var(--pd-ink-secondary)" }}>Куратор со степенью по вашей специальности сверяет структуру, ссылочный аппарат и список литературы с ГОСТ и требованиями вашей кафедры или совета. Автором работы остаётесь вы.</p><p style={{ margin: "0", fontSize: "14px", lineHeight: "1.6", color: "var(--pd-ink-muted)" }}>Проверенный здесь файл к заявке не прикладывается: материалы вы загрузите в личный кабинет.</p></div><div style={{ display: "flex", flexDirection: "column", gap: "12px", minWidth: "0" }}><a className="pd-lift ck-route" href="/students#norm"><span aria-hidden="true" style={{ width: "28px", height: "28px", borderRadius: "50%", background: "var(--pd-accent-tint)", display: "flex", alignItems: "center", justifyContent: "center" }}><span style={{ width: "15px", height: "15px", display: "block", background: "var(--pd-accent)", WebkitMask: "url('./assets/icons/file-text.svg') center/contain no-repeat", mask: "url('./assets/icons/file-text.svg') center/contain no-repeat" }}></span></span><span style={{ fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "15px", lineHeight: "1.4", fontWeight: "600", color: "var(--pd-ink)" }}>Диплом и ВКР: семь причин возврата с нормоконтроля</span><span aria-hidden="true" style={{ width: "18px", height: "18px", display: "block", background: "var(--pd-ink)", WebkitMask: "url('./assets/icons/arrow-right.svg') center/contain no-repeat", mask: "url('./assets/icons/arrow-right.svg') center/contain no-repeat" }}></span></a><a className="pd-lift ck-route" href="/normokontrol"><span aria-hidden="true" style={{ width: "28px", height: "28px", borderRadius: "50%", background: "var(--pd-accent-tint)", display: "flex", alignItems: "center", justifyContent: "center" }}><span style={{ width: "15px", height: "15px", display: "block", background: "var(--pd-accent)", WebkitMask: "url('./assets/icons/pd-degree.svg') center/contain no-repeat", mask: "url('./assets/icons/pd-degree.svg') center/contain no-repeat" }}></span></span><span style={{ fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "15px", lineHeight: "1.4", fontWeight: "600", color: "var(--pd-ink)" }}>Нормоконтроль диссертации: что проверяет куратор</span><span aria-hidden="true" style={{ width: "18px", height: "18px", display: "block", background: "var(--pd-ink)", WebkitMask: "url('./assets/icons/arrow-right.svg') center/contain no-repeat", mask: "url('./assets/icons/arrow-right.svg') center/contain no-repeat" }}></span></a><form className="pd-bform" style={{ marginTop: "6px", display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }} onSubmit={submit} method="post"><input type="text" name="company_website" tabIndex="-1" autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: "1px", height: "1px", opacity: "0", pointerEvents: "none" }} /><div role="group" aria-label="Способ связи для заявки" style={{ display: "inline-flex", gap: "4px", padding: "4px", background: "var(--pd-ink-inverse)", border: "1px solid var(--pd-border)", borderRadius: "999px", alignSelf: "flex-start", flex: "0 0 auto" }}>{(contactTabs ?? []).map((c: any, _i0: number) => (<React.Fragment key={_i0}>{c.active ? (<><button className="x5 x4" type="button" aria-pressed="true" onClick={c.pick} style={{ appearance: "none", border: "0", cursor: "pointer", background: "var(--pd-ink)", color: "var(--pd-ink-inverse)", borderRadius: "999px", padding: "0 20px", minHeight: "44px", display: "inline-flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "14px", lineHeight: "1.5", fontWeight: "600", transition: "background 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}>{c.label}</button></>) : null}{c.inactive ? (<><button className="x8 x4" type="button" aria-pressed="false" onClick={c.pick} style={{ appearance: "none", border: "0", cursor: "pointer", background: "transparent", color: "var(--pd-ink-muted)", borderRadius: "999px", padding: "0 20px", minHeight: "44px", display: "inline-flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "14px", lineHeight: "1.5", fontWeight: "600", transition: "background 180ms cubic-bezier(.2,0,.2,1),color 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}>{c.label}</button></>) : null}</React.Fragment>))}</div><input className="x9" type="text" name="name" autoComplete="name" required={true} placeholder="Ваше имя" aria-label="Ваше имя" style={{ flex: "1 1 260px", minWidth: "0", boxSizing: "border-box", height: "56px", padding: "0 18px", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "16px", color: "var(--pd-ink)", background: "var(--pd-ink-inverse)", border: "1px solid var(--pd-border)", borderRadius: "10px", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),box-shadow 180ms cubic-bezier(.2,0,.2,1)" }} /><input className="x9" type={contactType} name="contact" autoComplete={contactAuto} placeholder={contactPlaceholder} aria-label={contactPlaceholder} required={true} style={{ flex: "1 1 260px", minWidth: "0", boxSizing: "border-box", height: "56px", padding: "0 18px", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "16px", color: "var(--pd-ink)", background: "var(--pd-ink-inverse)", border: "1px solid var(--pd-border)", borderRadius: "10px", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),box-shadow 180ms cubic-bezier(.2,0,.2,1)" }} /><ConsultTime /><div style={{ display: "flex", flexDirection: "column", gap: "0" }}><div className="pd-agree" style={{ display: "flex", flexDirection: "column", gap: "0" }}><label htmlFor="ck-rq-privacy" style={{ display: "flex", minHeight: "32px", alignItems: "center", gap: "8px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)", cursor: "pointer" }}><input id="ck-rq-privacy" name="consent" type="checkbox" required={true} style={{ width: "16px", height: "16px", flex: "0 0 16px", margin: "0", cursor: "pointer" }} /><span>Даю <a className="xa" href="/consent" target="_blank" rel="noopener" style={{ color: "var(--pd-accent)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>согласие на обработку персональных данных</a></span></label><label htmlFor="ck-rq-terms" style={{ display: "flex", minHeight: "32px", alignItems: "center", gap: "8px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)", cursor: "pointer" }}><input id="ck-rq-terms" name="terms" type="checkbox" required={true} style={{ width: "16px", height: "16px", flex: "0 0 16px", margin: "0", cursor: "pointer" }} /><span>Принимаю <a className="xa" href="/offer" target="_blank" rel="noopener" style={{ color: "var(--pd-accent)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>оферту</a> и <a className="xa" href="/privacy" target="_blank" rel="noopener" style={{ color: "var(--pd-accent)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>политику</a></span></label></div></div><button className="x5 x4" type="submit" disabled={pending} style={{ appearance: "none", border: "0", cursor: "pointer", background: "var(--pd-ink)", color: "var(--pd-ink-inverse)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "15px", fontWeight: "600", padding: "0 34px", minHeight: "52px", boxSizing: "border-box", display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: "999px", transition: "background 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}>Отправить заявку</button>{error ? (<><div role="alert" style={{ flex: "1 1 100%", display: "flex", gap: "8px", alignItems: "flex-start", background: "var(--pd-err-bg)", border: "1px solid var(--pd-err-border)", borderRadius: "10px", padding: "12px 16px" }}><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-err-ink)" }}>{error}</span></div></>) : null}</form>{sent ? (<><div role="status" tabIndex={-1} data-sent="request" style={{ display: "flex", gap: "8px", alignItems: "flex-start", background: "var(--pd-ok-bg)", border: "1px solid var(--pd-ok-border)", borderRadius: "10px", padding: "12px 16px" }}><span style={{ width: "16px", height: "16px", flex: "0 0 16px", marginTop: "2px", background: "var(--pd-ok-ink)", WebkitMask: "url('./assets/icons/check.svg') center/contain no-repeat", mask: "url('./assets/icons/check.svg') center/contain no-repeat" }}></span><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ok-ink)" }}>Заявка принята.</span></div><div data-next="request" style={{ marginTop: "12px", border: "1px solid var(--pd-border)", borderRadius: "10px", background: "var(--pd-surface-quiet)", padding: "12px 16px" }}><span style={{ display: "block", fontSize: "14px", lineHeight: "1.4", fontWeight: "600", color: "var(--pd-ink)", marginBottom: "8px" }}>Что будет дальше</span><ol style={{ margin: "0", paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "4px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-secondary)" }}><li>Менеджер разберёт заявку и ответит в течение рабочего дня</li><li>Свяжемся удобным вам способом, чтобы уточнить задачу</li><li>Менеджер откроет вам личный кабинет — ссылка придёт на почту; там вы приложите материалы по перечню «Что подготовить»</li></ol></div></>) : null}</div></section></main><footer className="doc-foot doc-pad" id="contacts" style={{ position: "relative", zIndex: "1", maxWidth: "1220px", margin: "clamp(88px,8vw,128px) auto 0", padding: "48px 30px 24px", scrollMarginTop: "24px" }}><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "20px", flexWrap: "wrap", paddingBottom: "12px", borderBottom: "1px solid var(--pd-divider)" }}><span style={{ display: "flex", alignItems: "center", gap: "20px", flexWrap: "wrap", minWidth: "0" }}><a className="x1 x2" href="/" aria-label="ProDisser — на главную" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", flex: "0 0 auto", padding: "6px 10px", margin: "0 -10px", borderRadius: "10px", textDecoration: "none", fontFamily: "'Literata',Georgia,'Times New Roman',serif", fontSize: "21px", lineHeight: "1.24", fontWeight: "600", letterSpacing: ".005em", transition: "background 180ms cubic-bezier(.2,0,.2,1)" }}><span style={{ color: "var(--pd-accent)" }}>PRO</span><span style={{ color: "var(--pd-ink)" }}>DISSER</span></a><a className="xb" href="tel:+74954564323" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "15px", fontWeight: "500", color: "var(--pd-ink)", textDecoration: "none", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>+7 495 456 43 23</a><a className="xc" href="mailto:info.prodisser@gmail.com" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>info.prodisser@gmail.com</a></span><span style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: "0" }}><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)" }}>Пишите в Telegram — отвечаем в рабочее время</span><a className="xd xe" href="https://t.me/prodisser" target="_blank" rel="noopener noreferrer" aria-label="Telegram ProDisser" title="Telegram" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "44px", height: "44px", flex: "0 0 44px", border: "1px solid var(--pd-border)", borderRadius: "10px", background: "var(--pd-ink-inverse)", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),background 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}><span aria-hidden="true" style={{ width: "20px", height: "20px", display: "block", background: "var(--pd-accent)", WebkitMask: "url('./assets/icons/send.svg') center/contain no-repeat", mask: "url('./assets/icons/send.svg') center/contain no-repeat" }}></span></a><a className="xd xe" href="https://vk.ru/cmnrut" target="_blank" rel="noopener noreferrer" aria-label="VK — сообщество ProDisser во ВКонтакте" title="ВКонтакте" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "44px", height: "44px", flex: "0 0 44px", border: "1px solid var(--pd-border)", borderRadius: "10px", background: "var(--pd-ink-inverse)", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),background 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}><span aria-hidden="true" style={{ fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "14px", lineHeight: "1", fontWeight: "600", letterSpacing: ".02em", color: "var(--pd-accent)" }}>VK</span></a></span></div><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "20px", flexWrap: "wrap" }}><span style={{ display: "flex", alignItems: "center", gap: "18px", flexWrap: "wrap", minWidth: "0" }}><a className="xb" href="/contacts" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Контакты</a><a className="xb" href="/offer" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Публичная оферта</a><a className="xb" href="/privacy" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Политика конфиденциальности</a><a className="xb" href="/consent" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Обработка персональных данных</a><a className="xb" href="/privacy#cookies" data-pd-cookies={true} style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Настройки cookies</a></span></div><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "20px", flexWrap: "wrap", paddingTop: "8px" }}><span style={{ fontSize: "14px", lineHeight: "1.6", color: "var(--pd-ink-muted)" }}>© 2016—2026 ProDisser — научный консалтинг. Работаем по всей России</span></div></footer></div>
      </>
    );
  }
}

/** Страница ожила: обработчики подключены, кнопки отправки включаются (Р-508). */
export default class CheckPage extends CheckPageView {
  componentDidMount() {
    super.componentDidMount?.();
    this.setState({ __live: true });
  }
}
