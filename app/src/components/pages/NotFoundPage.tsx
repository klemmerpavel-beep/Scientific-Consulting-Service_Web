// @ts-nocheck — логика перенесена из макета дословно и правится только в макете.
'use client';
// Сгенерировано из NotFoundPage.dc.html через tools/dc-to-tsx.mjs.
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
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}.pd-topline{position:relative;z-index:5;box-sizing:border-box;max-width:1220px;min-height:44px;margin:0 auto;padding:0 30px;display:flex;align-items:center;justify-content:flex-end;gap:20px;font-family:'Inter','Helvetica Neue',Arial,sans-serif;font-size:14px;line-height:1.4;color:var(--pd-ink-muted)}.pd-topline a{display:inline-flex;align-items:center;min-height:44px;font-weight:600;color:var(--pd-ink);text-decoration:none;white-space:nowrap;transition:color 180ms cubic-bezier(.2,0,.2,1)}.pd-topline a:hover{color:var(--pd-accent)}.pd-topline+header{padding-top:4px!important}@media (max-width:560px){.pd-topline{justify-content:space-between}.pd-topline-hours{display:none}}@media (max-width:480px){.pd-topline{padding:0 20px}}@media print{.pd-topline{display:none}}
@media (max-width:430px){header.doc-head{gap:8px!important}header.doc-head .pd-cabinet{padding:0 8px!important;margin-right:-8px;font-size:14px!important}}

.x1:hover{background:rgba(216,228,243,.62) !important}
.x2:active{background:rgba(216,228,243,.84) !important}
.x3:hover{border-color:var(--pd-ink) !important}
.x4:active{transform:scale(.97) !important}
.x5:hover{color:var(--pd-accent-press) !important}
.x6:hover{background:var(--pd-button-hover) !important}
.x7:hover{border-color:var(--pd-accent) !important;background:var(--pd-accent-tint) !important}
.x8:hover{color:var(--pd-accent) !important}
`;

class NotFoundPageView extends React.Component<any, any> {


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

    } = v;
    return (
      <>
        <style dangerouslySetInnerHTML={{ __html: css }} />
        <div style={{ position: "relative", background: "var(--pd-ink-inverse)", color: "var(--pd-ink)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", WebkitFontSmoothing: "antialiased" }}><a className="pd-skip" href="#main">Перейти к содержанию</a><nav className="pd-topline" aria-label="Телефон и Telegram"><span className="pd-topline-hours">Пн—Пт 10:00—19:00</span><a href="tel:+74954564323">+7 495 456 43 23</a><a href="https://t.me/PavelKlemmer" target="_blank" rel="noopener noreferrer">Написать в Telegram</a></nav><header className="doc-head doc-pad" style={{ maxWidth: "1220px", margin: "0 auto", padding: "24px 30px 0", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "24px", flexWrap: "wrap" }}><a className="doc-mark x1 x2" href="/" aria-label="ProDisser — на главную" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", padding: "6px 10px", margin: "-6px -10px", borderRadius: "10px", fontFamily: "'Literata',Georgia,'Times New Roman',serif", fontSize: "27px", lineHeight: "1.24", fontWeight: "600", letterSpacing: ".005em", transition: "background 180ms cubic-bezier(.2,0,.2,1)" }}><span style={{ color: "var(--pd-accent)" }}>PRO</span><span style={{ color: "var(--pd-ink)" }}>DISSER</span></a><a className="pd-cabinet x3 x4" href="/cabinet" style={{ appearance: "none", cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: "44px", background: "transparent", border: "1px solid transparent", color: "var(--pd-ink)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "15px", fontWeight: "600", padding: "0 22px", borderRadius: "999px", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),color 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)" }}>Личный кабинет</a></header><main className="doc-pad" id="main" style={{ maxWidth: "1220px", margin: "0 auto", padding: "clamp(72px,10vw,140px) 30px clamp(72px,10vw,140px)" }}><div style={{ maxWidth: "52ch" }}><span style={{ display: "block", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "12px", lineHeight: "1.4", letterSpacing: ".06em", textTransform: "uppercase", color: "var(--pd-ink-muted)" }}>Ошибка 404</span><h1 style={{ margin: "12px 0 0", fontFamily: "'Literata',Georgia,'Times New Roman',serif", fontSize: "28px", lineHeight: "1.24", fontWeight: "500", letterSpacing: "-.015em", color: "var(--pd-ink)" }}>Такой страницы нет</h1><p style={{ margin: "20px 0 0", fontSize: "16px", lineHeight: "1.6", color: "var(--pd-ink-secondary)" }}>Адрес набран с опечаткой, страницу перенесли или её никогда не было. Разделы сайта перечислены ниже.</p><p style={{ margin: "16px 0 0", fontSize: "16px", lineHeight: "1.6", color: "var(--pd-ink-secondary)" }}>Если вы шли по ссылке с другого сайта и попали сюда — <a className="x5" href="mailto:info.prodisser@gmail.com" style={{ color: "var(--pd-accent)", textDecoration: "underline", textUnderlineOffset: "3px", textDecorationThickness: "1px", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>напишите нам</a>, поправим.</p></div><div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "28px" }}><a className="x6" href="/" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", background: "var(--pd-ink)", color: "var(--pd-ink-inverse)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "14px", fontWeight: "600", lineHeight: "1.2", padding: "0 24px", borderRadius: "999px", transition: "background 180ms cubic-bezier(.2,0,.2,1)" }}>На главную</a><a className="x7" href="/main" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", background: "transparent", border: "1px solid var(--pd-edge-neutral)", color: "var(--pd-ink)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "14px", fontWeight: "600", lineHeight: "1.2", padding: "0 20px", borderRadius: "999px", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),background 180ms cubic-bezier(.2,0,.2,1)" }}>Аспирантам</a><a className="x7" href="/students" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", background: "transparent", border: "1px solid var(--pd-edge-neutral)", color: "var(--pd-ink)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "14px", fontWeight: "600", lineHeight: "1.2", padding: "0 20px", borderRadius: "999px", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),background 180ms cubic-bezier(.2,0,.2,1)" }}>Студентам</a><a className="x7" href="/business" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", background: "transparent", border: "1px solid var(--pd-edge-neutral)", color: "var(--pd-ink)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "14px", fontWeight: "600", lineHeight: "1.2", padding: "0 20px", borderRadius: "999px", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),background 180ms cubic-bezier(.2,0,.2,1)" }}>Компаниям</a><a className="x7" href="/experts" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", background: "transparent", border: "1px solid var(--pd-edge-neutral)", color: "var(--pd-ink)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "14px", fontWeight: "600", lineHeight: "1.2", padding: "0 20px", borderRadius: "999px", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),background 180ms cubic-bezier(.2,0,.2,1)" }}>Экспертам</a><a className="x7" href="/proverka-oformleniya" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", background: "transparent", border: "1px solid var(--pd-edge-neutral)", color: "var(--pd-ink)", fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif", fontSize: "14px", fontWeight: "600", lineHeight: "1.2", padding: "0 20px", borderRadius: "999px", transition: "border-color 180ms cubic-bezier(.2,0,.2,1),background 180ms cubic-bezier(.2,0,.2,1)" }}>Проверка файла Word</a></div></main><footer className="doc-foot doc-pad" style={{ maxWidth: "1220px", margin: "32px auto 0", padding: "0 30px 40px" }}><div style={{ borderTop: "1px solid var(--pd-border)", paddingTop: "24px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "24px", flexWrap: "wrap" }}><div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "14px", lineHeight: "1.4" }}><a className="x8" href="/offer" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", color: "var(--pd-ink-secondary)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Публичная оферта</a><a className="x8" href="/privacy" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", color: "var(--pd-ink-secondary)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Политика обработки персональных данных</a><a className="x8" href="/consent" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", color: "var(--pd-ink-secondary)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Согласие на обработку персональных данных</a><a className="x8" href="/privacy#cookies" data-pd-cookies={true} style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", color: "var(--pd-ink-secondary)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>Настройки cookies</a><a className="x8" href="/" style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", color: "var(--pd-ink-secondary)", transition: "color 180ms cubic-bezier(.2,0,.2,1)" }}>На главную</a></div></div></footer></div>
      </>
    );
  }
}

/** Страница ожила: обработчики подключены, кнопки отправки включаются (Р-508). */
export default class NotFoundPage extends NotFoundPageView {
  componentDidMount() {
    super.componentDidMount?.();
    this.setState({ __live: true });
  }
}
