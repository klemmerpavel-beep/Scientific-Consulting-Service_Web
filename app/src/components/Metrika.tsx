'use client';

import { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { usePathname } from 'next/navigation';

import { LEAD_SENT_EVENT } from './LeadThanks';
import { QUESTION_OPEN_EVENT } from './QuestionButton';
import { EXPERT_SENT_EVENT, LEAD_FORM_FIELD, STEP_GOALS, contactKind, contactPlace } from '../lib/metrika-goals';
import {
  dropCounterData,
  openCookieSettings,
  readChoice,
  saveChoice,
  type Choice,
} from './cookie-choice';

/**
 * Счётчик посещаемости и уведомление о файлах cookies.
 *
 * Выключен, пока не задан номер: без `NEXT_PUBLIC_METRIKA_ID` компонент не
 * отдаёт ничего — ни счётчика, ни уведомления, — и со страниц не уходит ни
 * одного внешнего запроса. Номер читается при сборке, как и остальные
 * `NEXT_PUBLIC_*`, поэтому включение — это пересборка образа.
 *
 * Счётчик запускается только после согласия посетителя. Так требует
 * политика: правовым основанием обработки данных о посещении названо
 * согласие, выражаемое в этом самом уведомлении. Пока выбор не сделан,
 * счётчик не грузится и cookies сервиса не ставятся; отказ запоминается
 * так же, как согласие, и уведомление больше не показывается.
 *
 * Выбор можно изменить в любой момент (решение Р-783, исполняет Р-250):
 * ссылка «Настройки cookies» в подвале стирает его и снова показывает
 * уведомление. Отказ после согласия стирает cookies счётчика и
 * перезагружает страницу — уже загруженный сценарий Метрики иначе
 * продолжал бы работать до ухода со страницы.
 *
 * Вебвизор, запись движений курсора и копирование форм не включаются
 * намеренно. Вебвизор пишет содержимое полей, то есть имя, телефон и тему
 * работы, и отправляет их третьему лицу. Это отдельная передача
 * персональных данных, для которой нужны своё основание в политике и своя
 * строка в уведомлении Роскомнадзора.
 */
const METRIKA_ID = process.env.NEXT_PUBLIC_METRIKA_ID;

/** Идентификатор цели «Заявка отправлена» в Метрике (Р-409). */
export const LEAD_GOAL = 'lead';

/**
 * Где на странице стоит форма, из которой ушла заявка (Р-777): первый экран
 * или раздел по его `id` («request», «anketa»). Окно заявки из шапки — та же
 * форма раздела `#request` (Р-484), к моменту события окно уже закрыто, и
 * обе дают «request». Формы своих признаков в разметке не несут, поэтому
 * место выводится из положения формы. Ни поля, ни значения формы здесь не
 * читаются.
 */
export function leadPlace(form: unknown): string {
  if (typeof HTMLFormElement === 'undefined' || !(form instanceof HTMLFormElement)) return 'unknown';
  if (form.getBoundingClientRect().top + window.scrollY < window.innerHeight) return 'first-screen';
  return form.closest('section[id]')?.id ?? 'page';
}

/** Хранилище выбора; в частном окне обращение к нему может бросить ошибку. */
function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export default function Metrika() {
  // До монтирования выбора не знаем: на сервере localStorage нет. Держим
  // `undefined`, чтобы разметка сервера и первый проход в браузере совпали.
  const [choice, setChoice] = useState<Choice | undefined>(undefined);
  // Счётчик уже загружен на этой странице: отказ тогда требует перезагрузки.
  const started = useRef(false);
  // Уведомление открыто ссылкой «Настройки cookies» — фокус переводится на
  // него, чтобы с клавиатуры и в чтении экрана выбор был следующим шагом.
  const [reopened, setReopened] = useState(false);
  const region = useRef<HTMLDivElement>(null);
  // Кабинет счётчику не показывается (Р-250): ключ входа стоит прямо в
  // адресе `/cabinet/enter/<ключ>`, а в строке поиска реестров бывают ФИО,
  // телефоны и почта — Метрика унесла бы их в свои отчёты, хотя политика
  // обещает, что содержание заявок сервису не передаётся. Уведомление о
  // cookies поверх экранов кабинета тоже не к месту. Переход с сайта в
  // кабинет — обычная ссылка с полной загрузкой, поэтому уже запущенный
  // на публичной странице счётчик в кабинет не переносится.
  const pathname = usePathname();
  const cabinet = pathname === '/cabinet' || (pathname ?? '').startsWith('/cabinet/');

  useEffect(() => {
    if (METRIKA_ID && !cabinet) setChoice(readChoice(store()));
  }, [cabinet]);

  // «Настройки cookies» в подвале (Р-783): ссылка ведёт в раздел политики,
  // а при включённом счётчике перехватывается — выбор стирается, и
  // уведомление появляется снова.
  useEffect(() => {
    if (!METRIKA_ID || cabinet) return;
    const onClick = (event: MouseEvent) => {
      if (!openCookieSettings(event, store())) return;
      setChoice(null);
      setReopened(true);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [cabinet]);

  useEffect(() => {
    if (choice === 'yes') started.current = true;
  }, [choice]);

  useEffect(() => {
    if (reopened && choice === null) region.current?.focus();
  }, [reopened, choice]);

  // Цель «Заявка отправлена» (идентификатор `lead`) — по тому же событию,
  // что открывает окно благодарности (Р-406): только успешная отправка,
  // только при включённом счётчике и данном согласии. Нужна Директу, чтобы
  // считать заявки и учиться на них (решение Р-409). В цель не кладётся
  // ничего из формы: ни контакта, ни текста. С Р-777 к факту отправки
  // добавлены адрес страницы и место формы на ней — чтобы в отчёте было
  // видно, какая посадочная и какая форма приводят заявки.
  useEffect(() => {
    if (!METRIKA_ID || cabinet || choice !== 'yes') return;
    const onSent = (event: Event) => {
      const ym = (window as unknown as { ym?: (...args: unknown[]) => void }).ym;
      const form = (event as CustomEvent<{ form?: unknown } | null>).detail?.form;
      if (typeof ym === 'function') ym(Number(METRIKA_ID), 'reachGoal', LEAD_GOAL, { page: window.location.pathname, form: leadPlace(form) });
    };
    window.addEventListener(LEAD_SENT_EVENT, onSent);
    return () => window.removeEventListener(LEAD_SENT_EVENT, onSent);
  }, [cabinet, choice]);

  // Промежуточные цели (Р-1052) — при том же условии, что цель заявки:
  // счётчик включён, это не кабинет и посетитель согласился. Вызов `ym`
  // существует только после загрузки сценария, то есть после согласия.
  useEffect(() => {
    if (!METRIKA_ID || cabinet || choice !== 'yes') return;
    const goal = (name: string, params: Record<string, string>) => {
      const ym = (window as unknown as { ym?: (...args: unknown[]) => void }).ym;
      if (typeof ym === 'function') ym(Number(METRIKA_ID), 'reachGoal', name, { page: window.location.pathname, ...params });
    };
    let asked = false;
    const onQuestion = () => {
      if (asked) return;
      asked = true;
      goal(STEP_GOALS.question, {});
    };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href]');
      const kind = contactKind(link?.getAttribute('href'));
      if (kind !== null) goal(STEP_GOALS[kind], { place: contactPlace(link) });
    };
    // Начало заполнения (Р-1087): первый ввод в форме заявки за просмотр.
    // Берётся только факт и место формы; введённое не читается.
    let begun = false;
    const onInput = (event: Event) => {
      if (begun) return;
      const form = (event.target as Element | null)?.closest?.('form');
      if (!form || form.querySelector(LEAD_FORM_FIELD) === null) return;
      begun = true;
      goal(STEP_GOALS.start, { form: html.classList.contains('pd-rq-lock') ? 'dialog' : leadPlace(form) });
    };
    const onExpert = () => goal(STEP_GOALS.expert, {});
    const html = document.documentElement;
    let locked = html.classList.contains('pd-rq-lock');
    const watch = new MutationObserver(() => {
      const now = html.classList.contains('pd-rq-lock');
      if (now && !locked) goal(STEP_GOALS.request, {});
      locked = now;
    });
    watch.observe(html, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener(QUESTION_OPEN_EVENT, onQuestion);
    window.addEventListener(EXPERT_SENT_EVENT, onExpert);
    document.addEventListener('click', onClick, true);
    document.addEventListener('input', onInput, true);
    return () => {
      watch.disconnect();
      window.removeEventListener(QUESTION_OPEN_EVENT, onQuestion);
      window.removeEventListener(EXPERT_SENT_EVENT, onExpert);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('input', onInput, true);
    };
  }, [cabinet, choice]);

  if (!METRIKA_ID || cabinet || choice === undefined) return null;

  const decide = (v: Exclude<Choice, null>) => {
    saveChoice(store(), v);
    setReopened(false);
    if (v === 'no' && started.current) {
      // Согласие отозвано, а сценарий счётчика уже работает на странице:
      // стираем его cookies и записи и загружаем страницу заново без него.
      dropCounterData(document, store(), window.location.hostname);
      window.location.reload();
      return;
    }
    setChoice(v);
  };

  if (choice === 'yes') {
    return (
      <Script id="pd-metrika" strategy="afterInteractive">
        {`(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
m[i].l=1*new Date();for(var j=0;j<e.scripts.length;j++){if(e.scripts[j].src===r){return}}
k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
(window,document,"script","https://mc.yandex.ru/metrika/tag.js","ym");
ym(${Number(METRIKA_ID)},"init",{clickmap:true,trackLinks:true,accurateTrackBounce:true,webvisor:false});`}
      </Script>
    );
  }

  if (choice === 'no') return null;

  const btn: React.CSSProperties = {
    appearance: 'none',
    cursor: 'pointer',
    flex: '1 0 auto',
    minHeight: 44,
    padding: '0 20px',
    borderRadius: 999,
    fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif",
    fontSize: 14,
    fontWeight: 600,
    lineHeight: 1.2,
  };

  return (
    <div
      ref={region}
      tabIndex={-1}
      role="region"
      aria-label="Уведомление о файлах cookies"
      // По этой метке кнопка вопросов поднимается над уведомлением, пока
      // оно открыто: иначе на телефоне она закрывала бы «Разрешить»
      // (решения Р-403, Р-1051).
      data-pd-consent=""
      style={{
        position: 'fixed',
        left: 16,
        right: 16,
        bottom: 16,
        zIndex: 50,
        margin: '0 auto',
        maxWidth: 720,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '4px 16px',
        padding: '12px 16px',
        background: 'var(--pd-ink-inverse)',
        border: '1px solid var(--pd-border)',
        borderRadius: 14,
        boxShadow: '0 12px 32px rgba(20,22,28,.14)',
      }}
    >
      {/* Коротко и с раскрытием (Р-1077): прежний абзац закрывал на телефоне
          37 % экрана и поля формы. Полный текст не сокращён — он в свёртке. */}
      <div
        style={{
          flex: '1 1 300px',
          fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif",
          fontSize: 14,
          lineHeight: 1.4,
          color: 'var(--pd-ink-secondary)',
        }}
      >
        <p style={{ margin: 0 }}>
          С&nbsp;вашего согласия Яндекс.Метрика сохранит cookies для&nbsp;анализа посещаемости.
        </p>
        <details>
          <summary
            style={{
              cursor: 'pointer',
              width: 'fit-content',
              padding: '12px 0',
              lineHeight: '20px',
              fontWeight: 600,
              color: 'var(--pd-accent)',
            }}
          >
            Какие данные
          </summary>
          <p style={{ margin: '0 0 10px', maxHeight: '40vh', overflowY: 'auto' }}>
        {/* Формулировка по Политике 1.1, раздел «Файлы cookies и
            веб-аналитика»; её согласует юрист (Р-783, решение по умолчанию).
            Политика относит к данным счётчика адрес соединения — текст
            перечисляет данные так же, как она. */}
        Сайт использует счётчик Яндекс.Метрики для анализа посещаемости и оценки удобства
        страниц. С вашего согласия счётчик сохраняет файлы cookies и получает адрес
        соединения, сведения о браузере и устройстве, просмотренные страницы и действия на
        них. Имя, контакты и содержание заявок ему не передаются. Изменить выбор можно
        ссылкой «Настройки cookies» внизу страниц сайта. Подробности —{' '}
        {/* Подчёркнута: по одному цвету ссылку в абзаце не отличить
            (axe, link-in-text-block) — как «напишите нам» на странице 404. */}
        <a
          href="/privacy#cookies"
          style={{
            color: 'var(--pd-accent)',
            textDecoration: 'underline',
            textUnderlineOffset: 3,
            textDecorationThickness: 1,
          }}
        >
          в политике
        </a>
        .
          </p>
        </details>
      </div>
      <div style={{ display: 'flex', gap: 10, flex: '1 0 auto' }}>
        <button
          type="button"
          onClick={() => decide('no')}
          style={{
            ...btn,
            background: 'transparent',
            border: '1px solid var(--pd-edge-neutral)',
            color: 'var(--pd-ink)',
          }}
        >
          Отказаться
        </button>
        <button
          type="button"
          onClick={() => decide('yes')}
          style={{
            ...btn,
            background: 'var(--pd-ink)',
            border: 0,
            color: 'var(--pd-ink-inverse)',
          }}
        >
          Разрешить
        </button>
      </div>
    </div>
  );
}
