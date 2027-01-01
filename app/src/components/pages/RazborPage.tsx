// @ts-nocheck — логика перенесена из макета дословно и правится только в макете.
'use client';
// Сгенерировано из RazborPage.dc.html через tools/dc-to-tsx.mjs.
// Правки вносятся в макет и переносятся заново, а не здесь.
import React from 'react';
import { submitLead } from '../../lib/submit-lead';
import PhotoSlot from '../PhotoSlot';
import { ABOVE_THE_FOLD } from '../photos';

/** Текст благодарности по обработчику формы заявки — из макета (Р-406). */
const LEAD_THANKS: Record<string, string> = {};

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
.pd-lift{transition:transform 220ms cubic-bezier(.2,0,.2,1),box-shadow 220ms cubic-bezier(.2,0,.2,1)}
.pd-lift:hover,.pd-lift:focus-visible{transform:translateY(-5px)!important;box-shadow:0 10px 20px rgba(20,22,28,.09)!important}
@media (prefers-reduced-motion:reduce){html .pd-lift{transition:none!important}html .pd-lift:hover,html .pd-lift:focus-visible{transform:none!important}}
/* Статья «Разборов» (Р-1100): текст до 68 знаков в строке, справа — услуги и соседние статьи; до 1024 px — столбцом. Таблица до 600 px — строками с подписями столбцов. */
.rz-art{display:grid;grid-template-columns:minmax(0,68ch) minmax(0,300px);gap:64px;justify-content:space-between;align-items:start}
.rz-main{min-width:0;font-size:16px;line-height:1.6;color:var(--pd-ink-secondary)}
.rz-main h1{margin:0;font-family:'Literata',Georgia,'Times New Roman',serif;font-size:clamp(28px,3vw,40px);line-height:1.24;font-weight:500;letter-spacing:-.015em;color:var(--pd-ink)}
.rz-main h1 mark{background:var(--pd-accent-mark);color:inherit;border-radius:6px;padding:2px 0;box-shadow:-.1em 0 0 var(--pd-accent-mark),.1em 0 0 var(--pd-accent-mark);mix-blend-mode:multiply;box-decoration-break:clone;-webkit-box-decoration-break:clone}.rz-main h1 mark span{position:relative}
.rz-meta{margin:16px 0 0;font-size:13px;line-height:1.5;color:var(--pd-ink-muted)}
.rz-cover{display:block;width:100%;height:auto;margin-top:24px;border-radius:14px}
.rz-body{margin-top:24px}.rz-body>*{margin:16px 0 0}.rz-body>:first-child{margin-top:0}
.rz-body h2{margin:44px 0 0;font-family:'Literata',Georgia,'Times New Roman',serif;font-size:clamp(22px,2vw,28px);line-height:1.24;font-weight:500;letter-spacing:-.012em;color:var(--pd-ink)}
.rz-body b{font-weight:600;color:var(--pd-ink)}
.rz-body ol,.rz-body ul{padding-left:22px}.rz-body li{margin-top:10px}
.rz-body blockquote{margin:20px 0;padding:18px 20px;background:var(--pd-accent-tint);border-radius:14px;color:var(--pd-ink)}.rz-body blockquote p{margin:0}.rz-body blockquote p+p{margin-top:8px}
.rz-body table{width:100%;margin:20px 0;border-collapse:collapse;font-size:14px;line-height:1.5}.rz-body th,.rz-body td{text-align:left;vertical-align:top;padding:12px 14px 12px 0;border-top:1px solid var(--pd-border)}.rz-body th{font-weight:600;color:var(--pd-ink)}
.rz-cta{margin-top:56px;padding:clamp(20px,3vw,28px);background:var(--pd-accent-tint);border-radius:14px;display:flex;flex-direction:column;align-items:flex-start;gap:14px}.rz-cta h2{margin:0;font-family:'Literata',Georgia,'Times New Roman',serif;font-size:22px;line-height:1.4;font-weight:600;color:var(--pd-ink)}.rz-cta p{margin:0}
.rz-btn{display:inline-flex;align-items:center;min-height:48px;box-sizing:border-box;padding:12px 32px;border-radius:999px;background:var(--pd-ink);color:var(--pd-ink-inverse);font-size:15px;line-height:1.4;font-weight:600;transition:background 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)}.rz-btn:hover{background:var(--pd-button-hover);color:var(--pd-ink-inverse)}.rz-btn:active{transform:scale(.97)}
.rz-src{margin:32px 0 0;font-size:13px;line-height:1.5;color:var(--pd-ink-muted)}
.rz-aside{position:sticky;top:88px;margin-top:8px;padding:18px 20px;background:var(--pd-surface-quiet);border-radius:14px;font-size:14px;line-height:1.5}.rz-aside h2{margin:0;font-family:'Literata',Georgia,'Times New Roman',serif;font-size:17px;line-height:1.4;font-weight:600;color:var(--pd-ink)}.rz-aside ul{list-style:none;margin:4px 0 16px;padding:0}.rz-aside ul:last-child{margin-bottom:0}.rz-aside a{display:flex;align-items:center;min-height:44px;padding:4px 0;box-sizing:border-box}
@media (max-width:1024px){.rz-art{grid-template-columns:minmax(0,1fr);gap:40px}.rz-main{max-width:68ch}.rz-aside{position:static}}
@media (max-width:600px){.rz-body table,.rz-body tbody,.rz-body tr,.rz-body td{display:block}.rz-body thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.rz-body tr{padding:12px 0;border-top:1px solid var(--pd-border)}.rz-body td{padding:3px 0;border:0}.rz-body td::before{content:attr(data-l) ": ";color:var(--pd-ink-muted)}}
/* Шапка посадочной (Р-1030): «Оставить заявку» рядом с «Личным кабинетом»; до 560 px — две строки: вордмарк и кнопка, под ними «Личный кабинет» текстом (Р-268, Р-318); до 430 px кнопка 12 px с полями 16 px (Р-612). */
@media (max-width:560px){header.doc-head{display:grid!important;grid-template-columns:auto auto;justify-content:space-between;row-gap:6px!important}.sv-head{display:contents!important}.sv-headcta{grid-column:2;grid-row:1}.sv-head .pd-cabinet{grid-column:1;grid-row:2;justify-self:start;margin-left:-12px;padding:0 12px!important;font-size:14px!important}}
@media (max-width:430px){.sv-headcta{font-size:12px!important;padding:12px 16px!important}}
.pd-topline{position:relative;z-index:5;box-sizing:border-box;max-width:1220px;min-height:44px;margin:0 auto;padding:0 30px;display:flex;align-items:center;justify-content:flex-end;gap:20px;font-family:'Inter','Helvetica Neue',Arial,sans-serif;font-size:14px;line-height:1.4;color:var(--pd-ink-muted)}.pd-topline a{display:inline-flex;align-items:center;min-height:44px;font-weight:600;color:var(--pd-ink);text-decoration:none;white-space:nowrap;transition:color 180ms cubic-bezier(.2,0,.2,1)}.pd-topline a:hover{color:var(--pd-accent)}.pd-topline+header{padding-top:4px!important}@media (max-width:560px){.pd-topline{justify-content:space-between}.pd-topline-hours{display:none}}@media (max-width:480px){.pd-topline{padding:0 20px}}@media print{.pd-topline{display:none}}

.x1:hover{background:rgba(216,228,243,.62) !important}
.x2:active{background:rgba(216,228,243,.84) !important}
.x3:hover{border-color:var(--pd-ink) !important}
.x4:active{transform:scale(.97) !important}
.x5:hover{background:var(--pd-button-hover) !important;color:var(--pd-ink-inverse) !important}
.x6:hover{color:var(--pd-accent) !important}
.x7:hover{color:var(--pd-ink-secondary) !important}
.x8:hover{border-color:var(--pd-accent) !important;background:var(--pd-surface-quiet) !important}
.x9:active{transform:scale(.94) !important}
`;

class RazborPageView extends React.Component<any, any> {
/* Оболочка статьи «Разборов» (решение Р-1100). Форма заявки — на странице направления, её адрес даёт маршрут. */

  componentDidMount(){
    document.documentElement.lang = 'ru';
  }
  renderVals(){
    return { requestHref: this.props.requestHref };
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
      const outcome = await submitLead(e, "landing", key.slice('submit'.length).toLowerCase() || 'request');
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
      requestHref,
    } = v;
    return (
      <>
        <style dangerouslySetInnerHTML={{ __html: css }} />
        <div style={{ position: "relative", background: "var(--pd-ink-inverse)", color: "var(--pd-ink)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", WebkitFontSmoothing: "antialiased" }}><a className="pd-skip" href="#main">Перейти к содержанию</a><nav className="pd-topline" aria-label="Телефон и Telegram"><span className="pd-topline-hours">Пн—Пт 10:00—19:00</span><a href="tel:+74954564323">+7 495 456 43 23</a><a href="https://t.me/PavelKlemmer" target="_blank" rel="noopener noreferrer">Написать в Telegram</a></nav><header className="doc-head doc-pad" data-pd-stick={true} style={{ maxWidth: "1220px", margin: "0 auto", padding: "24px 30px 0", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "24px", flexWrap: "wrap" }}><a className="doc-mark x1 x2" href="/" aria-label="ProDisser — на главную" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", padding: "6px 10px", margin: "-6px -10px", borderRadius: "10px", fontFamily: "'Literata',Georgia,'Times New Roman',serif", fontSize: "27px", lineHeight: "1.24", fontWeight: "600", letterSpacing: ".005em", transition: "background 180ms cubic-bezier(.2,0,.2,1)" }}><span style={{ color: "var(--pd-accent)" }}>PRO</span><span style={{ color: "var(--pd-ink)" }}>DISSER</span></a><span className="sv-head" style={{ display: "flex", alignItems: "center", gap: "8px", flex: "0 0 auto" }}><a className="pd-cabinet x3 x4" href="/cabinet" style={{ appearance: "none", cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: "44px", background: "transparent", border: "1px solid transparent", color: "var(--pd-ink)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "15px", fontWeight: "600", padding: "0 22px", borderRadius: "999px", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),color 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}>Личный кабинет</a><a className="sv-headcta x5 x4" data-pd-stick-cta={true} href={requestHref} style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", boxSizing: "border-box", background: "var(--pd-ink)", color: "var(--pd-ink-inverse)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "15px", fontWeight: "600", padding: "12px 32px", borderRadius: "999px", whiteSpace: "nowrap", transition: "background 180ms cubic-bezier(.2,0,.2,1),color 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}>Оставить заявку</a></span></header><main className="doc-pad" id="main" style={{ maxWidth: "1220px", margin: "0 auto", padding: "clamp(28px,4vw,48px) 30px 0" }}>{this.props.children}</main><footer className="doc-foot doc-pad" style={{ position: "relative", zIndex: "1", maxWidth: "1220px", margin: "clamp(88px,8vw,128px) auto 0", padding: "48px 30px 24px", scrollMarginTop: "24px" }}><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "20px", flexWrap: "wrap", paddingBottom: "12px", borderBottom: "1px solid var(--pd-divider)" }}><span style={{ display: "flex", alignItems: "center", gap: "20px", flexWrap: "wrap", minWidth: "0" }}><a className="x1 x2" href="/" aria-label="ProDisser — на главную" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", flex: "0 0 auto", padding: "6px 10px", margin: "0 -10px", borderRadius: "10px", textDecoration: "none", fontFamily: "'Literata',Georgia,'Times New Roman',serif", fontSize: "21px", lineHeight: "1.24", fontWeight: "600", letterSpacing: ".005em", transition: "background 180ms cubic-bezier(.2,0,.2,1)" }}><span style={{ color: "var(--pd-accent)" }}>PRO</span><span style={{ color: "var(--pd-ink)" }}>DISSER</span></a><a className="x6" href="tel:+74954564323" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "15px", fontWeight: "500", color: "var(--pd-ink)", textDecoration: "none", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>+7 495 456 43 23</a><a className="x7" href="mailto:info.prodisser@gmail.com" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>info.prodisser@gmail.com</a></span><span style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: "0" }}><span style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)" }}>Пишите в Telegram — отвечаем в рабочее время</span><a className="x8 x9" href="https://t.me/prodisser" target="_blank" rel="noopener noreferrer" aria-label="Telegram ProDisser" title="Telegram" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "44px", height: "44px", flex: "0 0 44px", border: "1px solid var(--pd-border)", borderRadius: "10px", background: "var(--pd-ink-inverse)", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),background 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}><span aria-hidden="true" style={{ width: "20px", height: "20px", display: "block", background: "var(--pd-accent)", WebkitMask: "url('/assets/icons/send.svg') center/contain no-repeat", mask: "url('/assets/icons/send.svg') center/contain no-repeat" }}></span></a><a className="x8 x9" href="https://vk.ru/cmnrut" target="_blank" rel="noopener noreferrer" aria-label="VK — сообщество ProDisser во ВКонтакте" title="ВКонтакте" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "44px", height: "44px", flex: "0 0 44px", border: "1px solid var(--pd-border)", borderRadius: "10px", background: "var(--pd-ink-inverse)", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),background 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}><span aria-hidden="true" style={{ fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "14px", lineHeight: "1", fontWeight: "600", letterSpacing: ".02em", color: "var(--pd-accent)" }}>VK</span></a></span></div><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "20px", flexWrap: "wrap" }}><span style={{ display: "flex", alignItems: "center", gap: "18px", flexWrap: "wrap", minWidth: "0" }}><a className="x6" href="/tools" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Оформить список литературы по ГОСТ</a><a className="x6" href="/contacts" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Контакты</a><a className="x6" href="/offer" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Публичная оферта</a><a className="x6" href="/privacy" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Политика конфиденциальности</a><a className="x6" href="/consent" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Обработка персональных данных</a><a className="x6" href="/privacy#cookies" data-pd-cookies={true} style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", fontSize: "14px", lineHeight: "1.5", color: "var(--pd-ink-muted)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Настройки cookies</a></span></div><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "20px", flexWrap: "wrap", paddingTop: "8px" }}><span style={{ fontSize: "14px", lineHeight: "1.6", color: "var(--pd-ink-muted)" }}>© 2016—2026 ProDisser — научный консалтинг. Работаем по всей России</span></div></footer></div>
      </>
    );
  }
}

/** Страница ожила: обработчики подключены, кнопки отправки включаются (Р-508). */
export default class RazborPage extends RazborPageView {
  componentDidMount() {
    super.componentDidMount?.();
    this.setState({ __live: true });
  }
}
