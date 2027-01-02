'use client';

import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';

import { RAZBOR_CARDS } from '../../content/razbory-cards.generated';

/**
 * Карточки статей «Разборов» одного направления (Р-1100). В макете — тег
 * `<razbor-cards group="…">`. Сервер отдаёт все карточки: без сценария и
 * для поиска видны все ссылки. После оживления остаются три, остальные
 * раскрывает кнопка «Показать ещё статьи» (указание владельца 01.01.2027:
 * без числа, по центру под карточками).
 */
const SHOWN = 3;

const CSS = `
.rz-cards{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.rz-cards>li{display:flex;min-width:0}.rz-cards>li[hidden]{display:none}
.rz-card{display:flex;flex-direction:column;flex:1;min-width:0;overflow:hidden;background:var(--pd-ink-inverse);border:1px solid var(--pd-border);border-radius:14px;box-shadow:0 6px 14px rgba(20,22,28,.06),0 1px 2px rgba(20,22,28,.05);color:var(--pd-ink);text-decoration:none;transition:transform 220ms cubic-bezier(.2,0,.2,1),box-shadow 220ms cubic-bezier(.2,0,.2,1)}
.rz-card:hover,.rz-card:focus-visible{color:var(--pd-ink);transform:translateY(-5px);box-shadow:0 10px 20px rgba(20,22,28,.09)}
.rz-card img{display:block;width:100%;height:auto;aspect-ratio:1200/368;object-fit:cover}
.rz-text{display:flex;flex-direction:column;gap:8px;padding:18px 20px 20px}
.rz-title{margin:0;font-family:'Literata',Georgia,'Times New Roman',serif;font-size:17px;line-height:1.4;font-weight:600;text-wrap:balance}
.rz-note{margin:0;font-family:'Inter','Helvetica Neue',Arial,sans-serif;font-size:14px;line-height:1.5;color:var(--pd-ink-secondary)}
.rz-more{appearance:none;display:flex;align-items:center;width:fit-content;min-height:44px;margin:24px auto 0;padding:10px 22px;box-sizing:border-box;cursor:pointer;background:var(--pd-ink-inverse);border:1px solid var(--pd-border);border-radius:999px;font-family:'Inter','Helvetica Neue',Arial,sans-serif;font-size:15px;line-height:1.4;font-weight:600;color:var(--pd-ink);transition:border-color 180ms cubic-bezier(.2,0,.2,1)}
.rz-more:hover{border-color:var(--pd-ink)}
@media (max-width:900px){.rz-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:560px){.rz-cards{grid-template-columns:minmax(0,1fr)}}
@media (prefers-reduced-motion:reduce){.rz-card,.rz-more{transition:none}.rz-card:hover,.rz-card:focus-visible{transform:none}}
`;

export default function RazborCards({ group }: { group: string }) {
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  // null — страница ещё не ожила: видны все карточки, кнопки нет.
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => { setOpen(false); }, []);

  const cards = RAZBOR_CARDS[group] ?? [];
  const toggle = (event: MouseEvent) => {
    setOpen(!open);
    // Раскрытые карточки стоят выше кнопки: с клавиатуры фокус — на первую из
    // них. От мыши и касания (detail > 0) фокус не двигается: рамка читалась
    // как выделенная карточка (Р-1102).
    if (!open && event.detail === 0) requestAnimationFrame(() => list.current?.querySelectorAll<HTMLAnchorElement>('a')[SHOWN]?.focus({ preventScroll: true }));
  };

  return (
    <div>
      <style>{CSS}</style>
      <ul className="rz-cards" role="list" id={id} ref={list}>
        {cards.map(({ slug, title, card }, i) => (
          <li key={slug} hidden={open === false && i >= SHOWN}>
            <a className="rz-card" href={`/razbory/${slug}`}>
              <img src={`/assets/razbory/${slug}.webp`} alt="" width={1200} height={368} loading="lazy" decoding="async" />
              <div className="rz-text">
                <h3 className="rz-title">{title}</h3>
                <p className="rz-note">{card}</p>
              </div>
            </a>
          </li>
        ))}
      </ul>
      {open !== null && cards.length > SHOWN ? (
        <button type="button" className="rz-more" aria-expanded={open} aria-controls={id} onClick={toggle}>
          {open ? 'Свернуть' : 'Показать ещё статьи'}
        </button>
      ) : null}
    </div>
  );
}
