'use client';

import { useId, useState } from 'react';

import { CALL_SLOTS, callDays } from '../lib/consult-time';

/**
 * Необязательный выбор дня и времени консультации в форме заявки (Р-1099).
 * В макете — тег `<consult-time>`. Сомкнут, пока посетитель не нажал: форма
 * остаётся короткой. Дни считаются при раскрытии, а не при сборке страницы:
 * страница предсобрана, и дата сборки устарела бы. Значения уходят строкой
 * в поле «Сообщение» (`submit-lead.ts`); сомкнутый выбор не отправляется.
 */
const CSS = `
.pd-call{width:100%;box-sizing:border-box;min-width:0}
.pd-call-btn{appearance:none;border:0;background:transparent;padding:0;min-height:44px;display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-family:'Inter','Helvetica Neue',Arial,sans-serif;font-size:14px;line-height:1.5;font-weight:600;text-align:left;color:var(--pd-accent);transition:color 180ms cubic-bezier(.2,0,.2,1)}
.pd-call-btn:hover{color:var(--pd-accent-press)}
.pd-call-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;padding-top:4px}
.pd-call-f{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:14px;line-height:1.5;color:var(--pd-ink-secondary)}
.pd-call-f select{width:100%;height:48px;box-sizing:border-box;padding:0 12px;font-family:'Inter','Helvetica Neue',Arial,sans-serif;font-size:16px;color:var(--pd-ink);background:var(--pd-ink-inverse);border:1px solid var(--pd-border);border-radius:10px;transition:border-color 180ms cubic-bezier(.2,0,.2,1),box-shadow 180ms cubic-bezier(.2,0,.2,1)}
.pd-call-f select:focus-visible{border-color:var(--pd-accent);box-shadow:0 0 0 3px rgba(20,65,122,.16)}
.pd-call-note{margin:8px 0 0;font-size:14px;line-height:1.5;color:var(--pd-ink-muted)}
@media (scripting:none){.pd-call{display:none}}
`;

export default function ConsultTime() {
  const id = useId();
  const [days, setDays] = useState<{ key: string; label: string }[] | null>(null);

  return (
    <div className="pd-call">
      <style>{CSS}</style>
      <button
        type="button"
        className="pd-call-btn"
        aria-expanded={days !== null}
        aria-controls={id}
        onClick={() => setDays(days === null ? callDays(new Date()) : null)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" style={{ flex: '0 0 18px' }}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </svg>
        {days === null ? 'Выбрать время консультации' : 'Не выбирать время'}
      </button>
      <div id={id}>
        {days === null ? null : (
          <>
            <div className="pd-call-grid">
              <label className="pd-call-f">
                День
                <select name="call_day" defaultValue="">
                  <option value="">Любой рабочий день</option>
                  {days.map((day) => (
                    <option key={day.key} value={day.label}>{day.label}</option>
                  ))}
                </select>
              </label>
              <label className="pd-call-f">
                Время по{'\u00a0'}Москве
                <select name="call_slot" defaultValue="">
                  <option value="">Любое с{'\u00a0'}10:00 до{'\u00a0'}19:00</option>
                  {CALL_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>{slot}</option>
                  ))}
                </select>
              </label>
            </div>
            <p className="pd-call-note">Менеджер подтвердит время или предложит ближайшее.</p>
          </>
        )}
      </div>
    </div>
  );
}
