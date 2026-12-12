'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

import { areaOf } from '../lib/feedback';
import ContactButton, { CONTACT_CSS } from './ContactButton';

/**
 * Правый нижний угол страниц сайта: кнопка «Связаться» (решение Р-1036).
 *
 * Кнопки замечаний больше нет ни на сайте, ни в кабинете (решение Р-1050,
 * ответ владельца 12.12.2026 «Сайт и кабинет»): к запуску рекламы клиент из
 * объявления не должен видеть служебную кнопку, а адрес `?zamechaniya`
 * ничего не открывает. Собранные замечания остаются на экране «Замечания»
 * руководителя и в выгрузке исполнителю правок (Р-405); приём новых
 * (`/api/feedback`) снят вместе с кнопкой.
 *
 * Кнопки «Связаться» нет на «Экспертам» (действие страницы — анкета), в
 * прототипе кабинета и в самом кабинете (`showsContact`). В статической
 * витрине она есть.
 *
 * Монтируется из общей разметки (`layout.tsx`) под прежним именем: файл
 * разметки входит в отпечаток снимков кабинета (Р-214).
 */

/** Страницы сайта без кнопки «Связаться»: анкета экспертов и прототип кабинета. */
export function showsContact(pathname: string): boolean {
  if (areaOf(pathname) !== 'SITE') return false;
  const clean = pathname.replace(/\/+$/u, '') || '/';
  return !['/experts', '/cabinet-preview'].some((p) => clean === p || clean.startsWith(`${p}/`));
}

/**
 * Уведомление о cookies стоит внизу во всю ширину телефона: пока оно
 * открыто, кнопка поднимается над ним, а не закрывает «Разрешить».
 */
function useConsentLift(): number {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const measure = () => {
      const banner = document.querySelector('[data-pd-consent]');
      setLift(banner === null ? 0 : Math.ceil(banner.getBoundingClientRect().height) + 12);
    };
    measure();
    const watch = new MutationObserver(measure);
    watch.observe(document.body, { childList: true });
    window.addEventListener('resize', measure);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  return lift;
}

export default function FeedbackWidget() {
  const pathname = usePathname() ?? '/';
  const lift = useConsentLift();
  if (!showsContact(pathname)) return null;
  return (
    <div className="pd-ct-dock cab-no-print" style={{ ['--fb-lift' as string]: `${lift}px` }}>
      <style dangerouslySetInnerHTML={{ __html: CONTACT_CSS }} />
      <ContactButton />
    </div>
  );
}
