'use client';

// Из `lead-messages`, а не из `lead-schema`: схема заявки на zod браузеру не
// нужна, а импорт оттуда клал библиотеку в сборку каждой страницы (Р-1019).
import { FIELD_LABELS, RATE_LIMIT_MESSAGE } from './lead-messages';

/**
 * Отправка заявки из формы, перенесённой из макета.
 *
 * Формы в макетах не знают ни про сервер, ни про состояния отправки: их
 * обработчик только поднимал флаг «отправлено». Здесь этот обработчик
 * оборачивается — данные собираются прямо из формы по атрибутам name, поэтому
 * добавление поля в макет не требует правок здесь.
 */

/**
 * Момент, когда страница ожила в браузере. Разница до отправки отличает
 * человека от робота. Считаем от загрузки страницы, а не от появления формы:
 * так не нужно ничего вызывать из перенесённых компонентов, а значит нечему
 * и не сработать — на этом уже споткнулись, и все заявки уходили в спам.
 */
const pageShownAt = Date.now();

/** Определяем, куда именно уходит контакт: поле переключается вкладками */
function contactKind(form: HTMLFormElement): 'email' | 'phone' {
  const input = form.querySelector<HTMLInputElement>('input[name="contact"]');
  return input?.type === 'tel' ? 'phone' : 'email';
}

function collect(form: HTMLFormElement, source: string, formName: string) {
  const data = new FormData(form);
  const str = (k: string) => {
    const v = data.get(k);
    return typeof v === 'string' ? v.trim() : undefined;
  };
  return {
    source,
    form: formName,
    contactKind: contactKind(form),
    contact: str('contact') ?? '',
    name: str('name'),
    organization: str('organization'),
    topic: str('topic'),
    speciality: str('speciality'),
    need: str('need'),
    deadline: str('deadline') ?? str('term'),
    direction: str('direction'),
    message: str('message'),
    consent: data.get('consent') !== null,
    terms: data.get('terms') !== null,
    marketing: data.get('marketing') !== null,
    publish: data.get('publish') !== null,
    company_website: str('company_website') ?? '',
    elapsed: Date.now() - pageShownAt,
  };
}

/**
 * Каждое поле с ошибкой помечается `aria-invalid`, первое получает фокус —
 * иначе на длинной форме ошибку не найти. Прежде помечалось только первое:
 * чтение экрана по полям не называло остальные ошибочными (решение Р-241).
 */
function markErrors(form: HTMLFormElement, fieldErrors: Record<string, string>) {
  let first: HTMLElement | null = null;
  for (const name of Object.keys(fieldErrors)) {
    const el = form.querySelector<HTMLElement>(`[name="${CSS.escape(name)}"]`);
    if (el === null) continue;
    el.setAttribute('aria-invalid', 'true');
    first ??= el;
  }
  first?.focus({ preventScroll: false });
}

export type SubmitOutcome =
  | { ok: true; id: string }
  | { ok: false; message: string; fieldErrors: Record<string, string> };

export async function submitLead(
  event: { preventDefault: () => void; currentTarget: HTMLFormElement },
  source: string,
  formName: string,
): Promise<SubmitOutcome> {
  event.preventDefault();
  const form = event.currentTarget;

  // Снимаем прошлые отметки, иначе поле останется красным после исправления
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));

  // Родная проверка браузера идёт первой: она уже подписана и озвучивается
  if (typeof form.reportValidity === 'function' && !form.reportValidity()) {
    return { ok: false, message: '', fieldErrors: {} };
  }

  // Витрина проекта: страницы выложены статикой, сервера за ними нет.
  // Форма проверяется по-настоящему, но отправлять заявку некуда — честнее
  // сказать это прямо, чем показать «Заявка принята» и потерять человека.
  if (process.env.NEXT_PUBLIC_PREVIEW === '1') {
    return {
      ok: false,
      message:
        'Это витрина проекта: страницы показаны без сервера, заявка никуда не отправляется. '
        + 'На рабочем сайте она сохраняется в базу и уходит ответственному.',
      fieldErrors: {},
    };
  }

  // Место формы (Р-593): та же форма, открытая окном заявки, пишется как
  // `dialog` — окно ставит ей класс `pd-rq-open` (Р-484, Р-1046, п. 7
  // договорённостей выпуска «Конверсия-1»). Своей формы у окна нет, поэтому
  // без этой метки заявку из окна не отличить от заявки внизу страницы.
  const place = form.classList.contains('pd-rq-open') ? 'dialog' : formName;
  const payload = collect(form, source, place);

  let res: Response;
  try {
    res = await fetch('/api/lead', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    return {
      ok: false,
      message: 'Не удалось связаться с сервером. Проверьте соединение и попробуйте ещё раз.',
      fieldErrors: {},
    };
  }

  type LeadResponse = {
    ok?: boolean;
    id?: string;
    message?: string;
    errors?: Record<string, string>;
  };
  let body: LeadResponse | null = null;
  try {
    body = (await res.json()) as LeadResponse;
  } catch {
    /* тело может быть пустым — сообщение соберём по коду ответа */
  }

  if (res.ok && body?.ok) {
    form.reset();
    return { ok: true, id: String(body.id ?? '') };
  }

  const fieldErrors: Record<string, string> = body?.errors ?? {};
  if (Object.keys(fieldErrors).length) markErrors(form, fieldErrors);

  const listed = Object.entries(fieldErrors)
    .map(([k, v]) => `${FIELD_LABELS[k] ?? k}: ${v}`)
    .join('. ');

  return {
    ok: false,
    message:
      listed ||
      body?.message ||
      (res.status === 429
        ? RATE_LIMIT_MESSAGE
        : 'Не удалось отправить заявку. Попробуйте ещё раз или напишите нам на почту.'),
    fieldErrors,
  };
}
