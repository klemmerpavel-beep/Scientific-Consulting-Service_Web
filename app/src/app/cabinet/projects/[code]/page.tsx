import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { MONO } from '../../../../components/cabinet/tokens';
import ActionError from '../../../../components/cabinet/ActionError';
import { AccessLink } from '../../../../components/cabinet/AccessLink';
import Shell from '../../../../components/cabinet/Shell';
import {
  Notice,
  Outcome,
  Board,
  BoardColumn,
  BOARD_FOLLOW_MIN,
  Button,
  Checkbox,
  ButtonLink,
  Chip,
  Disclosure,
  Field,
  FileField,
  Form,
  FormActions,
  Heading,
  MaterialList,
  Mono,
  ProgressPanel,
  ScreenTop,
  Roadmap,
  Select,
  Text,
  Thread,
  authorName,
  plural,
  formatDate,
  formatDay,
  versionState,
  formatSize,
  formatTime,
  type MaterialRow,
  type RoadmapItem,
  type StageStateKey,
} from '../../../../components/cabinet/ui';
import { SANS } from '../../../../components/cabinet/tokens';
import {
  CLOSED_FOR_PRACTICE,
  CLIENT_HIDDEN_EVENTS,
  can,
  contributionRefusal,
  staffClientLine,
  staffExpertLine,
  curatorLine,
  EXPERT_ROLE_LABEL,
  expertLine,
  expertRoleLabel,
  presentClientReason,
  presentReturnText,
  workClosed,
  type Actor,
} from '../../../../lib/cabinet/access';
import { checklistCounts } from '../../../../lib/cabinet/checklist-marks';
import { prepareList, prepareOpen, prepareStatus } from '../../../../lib/cabinet/prepare-lists';
import { approvalDueLabel, clientApprovalDue } from '../../../../lib/cabinet/approval-text';
import { emptyPlan } from '../../../../lib/cabinet/empty-plan';
import { ratingFor } from '../../../../lib/cabinet/ratings';
import { RATING_TEXT_MAX } from '../../../../lib/cabinet/rating-stats';
import {
  CONTACT_LABEL,
  contactsOf,
  curatorContacts,
  fullSupportOn,
  listedContacts,
} from '../../../../lib/cabinet/channels';
import { contactLabelFor, managerMailHref, messageFormTexts } from '../../../../lib/cabinet/staff-texts';
import { stageLabel } from '../../../../lib/cabinet/stage-state';
import {
  PROJECT_STATUS_ACTION,
  PROJECT_STATUS_LABEL,
  nextProjectStatuses,
  pauseReasonOf,
} from '../../../../lib/cabinet/project-status';
import { templateLength } from '../../../../lib/cabinet/projects';
import { daysPast } from '../../../../lib/cabinet/clock';
import { UPLOADED_NEXT, uploadedLine } from '../../../../lib/cabinet/works-answer';
import { workDuePassed } from '../../../../lib/cabinet/missed';
import { MESSAGE_MAX, curatorUnread, internalUnread, listMessages, unreadCount } from '../../../../lib/cabinet/messages';
import { OUTCOME_ANCHOR, OUTCOME_FLAGS, doneLine, inOutcomeWindow, workCreatedLine } from '../../../../lib/cabinet/outcome-lines';
import { noticeFate } from '../../../../lib/cabinet/outbox';
import DropFlag from '../../../../components/cabinet/DropFlag';
import { CuratorProfileFold } from '../../../../components/cabinet/CuratorProfile';
import {
  curators,
  curatorTasksData,
  executorNames,
  experts,
  lastClientReturn,
  projectByCode,
  projectLead,
  curatorDoneCount,
  projectMaterials,
  pendingActions,
} from '../../../../lib/cabinet/queries';
import { curatorPanel, curatorReturnHead } from '../../../../lib/cabinet/curator-tasks';
import { leadNumberLabel } from '../../../../lib/cabinet/lead-labels';
import { bookRowOf, paidShare } from '../../../../lib/cabinet/book-row';
import { PAYMENT_CLOSED_STATUSES, formatAmount, orderBalance } from '../../../../lib/cabinet/money';
import { orderMoneyLine } from '../../../../components/cabinet/OrderMoney';
import { ownPayoutTotals, paymentDocumentLines, projectContract } from '../../../../lib/cabinet/finance';
import { requireActor } from '../../../../lib/cabinet/session';
import { menuLabel } from '../../../../lib/cabinet/nav';
import { flashEntry, formDraft } from '../../../../lib/cabinet/flash';
import {
  createStage,
  dropStage,
  shiftStage,
  planFromTemplate,
  postMessage,
  saveStage,
  setExpert,
  setManager,
  uploadMaterialWithNote,
  openAccessForClient,
  rateWorkAction,
} from '../../actions';

export const metadata: Metadata = { title: 'Работа' };

export const dynamic = 'force-dynamic';

/**
 * Подписи событий ленты.
 *
 * Событие о назначении исполнителя клиенту не показывается: для него
 * работу ведёт куратор, а состав привлечённых специалистов — внутреннее
 * дело практики.
 */
const EVENT_LABEL: Record<string, string> = {
  PROJECT_CREATED: 'Работа взята в сопровождение',
  MANAGER_ASSIGNED: 'Работу принял другой менеджер',
  EXPERT_ASSIGNED: 'Назначен куратор',
  PLAN_CHANGED: 'План работ изменён',
  STAGE_DUE_CHANGED: 'Перенесён срок этапа',
  PROJECT_DUE_CHANGED: 'Перенесён срок работы',
  STAGE_STATE_CHANGED: 'Этап сменил состояние',
  STAGE_RETURNED: 'Этап возвращён с замечаниями',
  VERSION_UPLOADED: 'Приложена новая версия материала',
  PROJECT_STATUS_CHANGED: 'Состояние работы изменено',
  STAGE_HANDED_OVER: 'Куратор сдал этап менеджеру',
  STAGE_HANDOVER_RECALLED: 'Куратор отозвал сдачу этапа',
  STAGE_HANDED_BACK: 'Этап возвращён куратору',
  // Перенос работы к другому клиенту — строка для практики (Р-873).
  CLIENT_CHANGED: 'Работа перенесена к другому клиенту',
};


/**
 * Строка истории: что именно произошло, а не какого рода было событие.
 *
 * Прежде история писала «Этап сменил состояние» — двенадцать одинаковых
 * строк подряд, по которым нельзя восстановить ход работы. Подробности
 * лежат в `payload` с первого спринта и просто не доставались: номер
 * этапа, его название, откуда и куда он перешёл, номер версии материала
 * (решение Р-197).
 */
/**
 * Номер этапа на момент события: перестановка не перенумеровывает прежние
 * строки истории (требование М-11, решение Р-303).
 */
function atPosition(data: Record<string, unknown>, stage: { position: number }): number {
  return typeof data.position === 'number' ? data.position : stage.position;
}

function eventLine(
  kind: string,
  payload: unknown,
  stages: readonly { id: string; position: number; title: string }[],
  materials: readonly { id: string; title: string }[],
  staff: boolean,
  actor: Actor,
  executors: ReadonlyMap<string, string> = new Map(),
): string {
  const data = (payload ?? {}) as Record<string, unknown>;
  // Назначение исполнителя куратору и руководителю — с именем, снятие —
  // словами (требование М-16, ОМ-24, решение Р-298).
  if (kind === 'EXPERT_ASSIGNED' && (actor.role === 'MANAGER' || actor.role === 'HEAD')) {
    if (data.expertId === null) return 'Куратор снят';
    const name = typeof data.expertId === 'string' ? executors.get(data.expertId) : undefined;
    return name === undefined ? 'Назначен куратор' : `Назначен куратор: ${name}`;
  }
  // Передача работы: практике — кто, кому и почему; куратору — кому;
  // клиенту — без имён и причины (требование РК-08, решение Р-344; ОЭ-3б).
  if (kind === 'MANAGER_ASSIGNED' && typeof data.to === 'string') {
    if (actor.role === 'CLIENT') return 'Сменился менеджер работы';
    if (actor.role === 'EXPERT') return `Работу ведёт другой менеджер: ${data.to}`;
    const by = typeof data.by === 'string' ? data.by : 'руководитель';
    const reason = typeof data.reason === 'string' && data.reason !== '' ? `: ${data.reason}` : '';
    return `Работу передал ${by} менеджеру ${data.to}${reason}`;
  }
  const stage = stages.find((item) => item.id === data.stageId);
  const material = materials.find((item) => item.id === data.materialId);

  // Возврат клиентом — с текстом замечаний; эксперту — без контактов
  // (решение Р-281, О-5).
  if (kind === 'STAGE_RETURNED') {
    const where = stage === undefined ? 'Этап' : `Этап ${atPosition(data, stage)} «${stage.title}»`;
    const text = presentReturnText(actor, {
      reason: typeof data.text === 'string' ? data.text : null,
      contactHint: data.contactHint === true,
    });
    return text === null ? `${where} возвращён с замечаниями` : `${where} возвращён с замечаниями: ${text}`;
  }

  // Сдача этапа куратором и возврат ему — с номером и названием этапа;
  // причина возврата — в строке (требование Э-05, решение Р-325).
  if (kind === 'STAGE_HANDED_OVER' || kind === 'STAGE_HANDOVER_RECALLED' || kind === 'STAGE_HANDED_BACK') {
    const where = stage === undefined ? 'этап' : `этап ${atPosition(data, stage)} «${stage.title}»`;
    if (kind === 'STAGE_HANDED_OVER') return `Куратор сдал менеджеру ${where}`;
    if (kind === 'STAGE_HANDOVER_RECALLED') return `Куратор отозвал сдачу: ${where}`;
    const reason = typeof data.reason === 'string' && data.reason !== '' ? `: ${data.reason}` : '';
    return `Менеджер вернул куратору ${where}${reason}`;
  }

  if (kind === 'STAGE_STATE_CHANGED') {
    const from = typeof data.from === 'string' ? stageLabel(data.from as StageStateKey, staff) : null;
    const to = typeof data.to === 'string' ? stageLabel(data.to as StageStateKey, staff) : null;
    // Название этапа само нередко содержит двоеточие («Расчётная часть:
    // первая редакция»), поэтому оно берётся в кавычки, а не приписывается
    // через ещё одно двоеточие.
    const where = stage === undefined ? 'Этап' : `Этап ${atPosition(data, stage)} «${stage.title}»`;
    // Согласование названо по способу: вами, куратором по вашему
    // подтверждению или по истечении срока (О-6, решения Р-290, Р-292).
    // Основание пишет практика, и в нём бывают контакты клиента, поэтому
    // эксперту оно не показывается (Р-150).
    const basis = typeof data.reason === 'string' && data.reason !== '' ? data.reason : null;
    if (data.via === 'CLIENT_APPROVE') {
      return actor.role === 'CLIENT' ? `${where} согласован вами` : `${where} согласован клиентом`;
    }
    if (data.via === 'STAFF_FOR_CLIENT') {
      if (actor.role === 'CLIENT') {
        return `${where} согласован менеджером по вашему подтверждению${basis === null ? '' : `: ${basis}`}`;
      }
      return actor.role === 'EXPERT' || basis === null
        ? `${where} согласован за клиента`
        : `${where} согласован за клиента: ${basis}`;
    }
    if (data.via === 'AUTO_ACCEPT') {
      return `${where} принят по истечении срока согласования (п. 7.3 оферты)`;
    }
    if (to === null) return `${where} — состояние изменено`;
    // Переход описан словами: знак-стрелка — украшение, а правило облика
    // требует штриховых значков, не символов. Причина перехода — следом
    // (решение Р-288); куратору — без неё: она написана клиенту (Р-414).
    const line = from === null ? `${where} — ${to}` : `${where} — ${to} (было «${from}»)`;
    const why = presentClientReason(actor, data.reason);
    return why === null ? line : `${line}: ${why}`;
  }

  // Состав плана — словами: что переставлено, удалено, заведено по шаблону
  // (требование М-11, решение Р-303).
  if (kind === 'PLAN_CHANGED') {
    const title = typeof data.title === 'string' ? `«${data.title}»` : '';
    if (data.action === 'moved') return `План работ изменён: этап ${title} перемещён с ${data.from} на ${data.to} место`;
    if (data.action === 'removed') return `План работ изменён: удалён этап ${data.position} ${title}`;
    if (data.action === 'template') return `План работ заведён по шаблону: этапов — ${data.count}`;
    return 'План работ изменён';
  }

  // Перенос срока — с датами и причиной (требование М-15, решение Р-302).
  if (kind === 'STAGE_DUE_CHANGED') {
    const where = stage === undefined ? 'Этап' : `Этап ${atPosition(data, stage)} «${stage.title}»`;
    const to = typeof data.dueTo === 'string' ? formatDate(new Date(`${data.dueTo}T00:00:00Z`)) : null;
    const line = to === null ? `${where} — срок снят` : `${where} — срок перенесён на ${to}`;
    // Причину переноса пишут клиенту: куратору — без неё, как причину
    // перевода этапа (Р-414; аудит 15.11.2026, П-4; решение Р-915).
    const why = presentClientReason(actor, data.reason);
    return why === null ? line : `${line}: ${why}`;
  }

  // Перенос срока работы — с датой и причиной (УМ-12, Р-391).
  if (kind === 'PROJECT_DUE_CHANGED') {
    const to = typeof data.dueTo === 'string' ? formatDate(new Date(`${data.dueTo}T00:00:00Z`)) : null;
    const line = to === null ? 'Срок работы снят' : `Срок работы перенесён на ${to}`;
    const why = presentClientReason(actor, data.reason);
    return why === null ? line : `${line}: ${why}`;
  }

  if (kind === 'PROJECT_STATUS_CHANGED') {
    const to = typeof data.to === 'string' ? data.to : null;
    const line: Record<string, string> = {
      ACTIVE: 'Работа возобновлена',
      PAUSED: 'Работа приостановлена',
      COMPLETED: 'Работа завершена',
      CANCELLED: 'Работа отменена',
    };
    // Причина приостановки и отмены видна в истории (Т-21, Р-299);
    // куратору — без неё, как и в письме ему (Э-09, Р-414).
    const said = (to === null ? undefined : line[to]) ?? EVENT_LABEL[kind]!;
    const why = presentClientReason(actor, data.reason);
    return why === null ? said : `${said}: ${why}`;
  }

  if (kind === 'VERSION_UPLOADED') {
    const number = typeof data.version === 'number' ? `версия ${data.version}` : 'новая версия';
    return material === undefined
      ? `Приложена ${number} материала`
      : `Приложена ${number} материала «${material.title}»`;
  }

  return EVENT_LABEL[kind] ?? kind;
}

/**
 * Материалов в колонке видно столько, сколько помещается; остальные —
 * прокруткой. Дюжины хватает: длиннее человек уходит на свой экран, где
 * есть отбор по этапам и полная история версий.
 */
const MATERIALS_IN_COLUMN = 12;

/** Ссылка в строке исхода — подчёркнута цветом строки (решение Р-725). */
const OUTCOME_LINK = { color: 'inherit', textDecoration: 'underline', textUnderlineOffset: 3 } as const;

/** Якорь формы «Управления работой»: прокрутка не прячет её под шапкой (Р-487). */
const MANAGE_ANCHOR = { display: 'block', height: 0, scrollMarginTop: 96 } as const;
/** Ссылка-переход в «О работе»: цель нажатия 44 px добирается отступом (Р-929). */
const ABOUT_LINK = { display: 'inline-flex', alignItems: 'center', minHeight: 44, fontFamily: SANS, fontSize: 14 } as const;

export default async function ProjectScreen({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{
    error?: string;
    manage?: string;
    briefApplied?: string;
    rated?: string;
    created?: string;
    done?: string;
  }>;
}) {
  const actor = await requireActor(`/cabinet/projects/${(await params).code}`);

  const { code } = await params;
  // Отказ действия «Управления работой»: причина у своей формы, свёртка
  // раскрыта, поля заполнены введённым (решение Р-279).
  const { error: errorId, manage, briefApplied, rated, created, done: doneFlag } = await searchParams;
  // Короткое подтверждение исхода действия (Ф-12, решение Р-923).
  const doneText = doneLine(doneFlag);
  const failure = await flashEntry(errorId);
  const draft = (await formDraft(errorId)) ?? {};
  // Кнопки «Изменить карточку», «Куратор», «Менеджер» под названием открывают
  // свёртку сразу на своей форме (решение Р-487).
  const manageOpen =
    manage === '1' ||
    (failure?.slot !== undefined && ['project', 'status', 'expert', 'manager'].includes(failure.slot));
  const project = await projectByCode(actor, decodeURIComponent(code));
  // Чужой проект не отличается от несуществующего: иначе перебор кодов
  // показывал бы, какие проекты есть у практики.
  if (project === null) notFound();

  const ref = {
    id: project.id,
    clientId: project.clientId,
    managerId: project.managerId,
    expertId: project.expertId,
  };
  const forClient = actor.role === 'CLIENT';
  const mayEdit = can(actor, 'STAGE_EDIT', ref);
  // План работ меняется только у действующей работы: этапы
  // приостановленной, завершённой и отменённой не правятся (решение Р-240).
  const mayEditStages = mayEdit && project.status === 'ACTIVE';
  // Шаблон типа — для кнопки «Завести план по шаблону» (М-11, Р-303).
  const templateSize = mayEditStages && project.stages.length === 0 ? await templateLength(actor, project.id) : 0;
  // Закрытая работа — только чтение: карточка и исполнитель не правятся,
  // остаётся «Возобновить» (требование М-10, решение Р-293).
  const closed = workClosed(project.status);
  const mayAssign = can(actor, 'PROJECT_ASSIGN_EXPERT', ref) && !closed;
  const maySeeContacts = can(actor, 'CONTACTS_VIEW', ref);
  const mayWrite = can(actor, 'MESSAGE_READ', ref);
  // Способы связи клиента видит тот же, кто видит его контакты: телефон и
  // ссылка на мессенджер — персональные данные (решение Р-198).
  const clientChannels =
    maySeeContacts && project.client.userId !== null
      ? await contactsOf(actor, ref, project.client.userId)
      : [];
  // Полное сопровождение — отдельной строкой, не способом связи (П-09, Р-401).
  const clientContacts = listedContacts(clientChannels);
  const clientFullSupport = fullSupportOn(clientChannels);
  const mayUpload = can(actor, 'MATERIAL_UPLOAD', ref);
  // Способы связи куратора — практике работы, в «О работе» рядом с ним
  // (требование Э-10, решение Р-330; Р-298).
  const expertContacts =
    project.expertId !== null && can(actor, 'CURATOR_CONTACTS_VIEW', ref) ? await curatorContacts(actor, ref) : [];
  const forExpert = actor.role === 'EXPERT';
  // Своё вознаграждение по этой работе — в «Ваша работа» (Э-13, Р-332).
  const myPayout = forExpert ? await ownPayoutTotals(actor, project.id) : null;
  const unread = mayWrite ? await unreadCount(actor, project.id) : 0;
  // Непрочитанное во внутренней ветке — только участнику ветки, менеджеру
  // работы и руководителю: клиенту и куратору число не считается и в данные
  // экрана не попадает (решение Р-739; Р-336).
  const internalNew = can(actor, 'INTERNAL_MESSAGE', ref) ? await internalUnread(actor, project.id) : 0;
  // Ветка «куратор — менеджер» (Н-6, решение Р-935): есть, пока у работы
  // есть куратор; куратору она — единственный путь вопроса в кабинете.
  const mayCuratorThread = can(actor, 'CURATOR_MESSAGE', ref) && project.expertId !== null;
  const curatorNew = mayCuratorThread ? await curatorUnread(actor, project.id) : 0;
  // Короткий разговор виден прямо на экране заказа: уходить за ним на
  // отдельный экран, чтобы прочитать три строки, незачем. Прочитанным он
  // здесь не помечается — отметку ставит открытие самой переписки.
  const thread = mayWrite ? await listMessages(actor, project.id, { last: 8 }) : [];
  const expertList = mayAssign ? await experts(actor) : [];
  // Передать работу другому менеджеру может только руководитель (Р-149;
  // названия ролей — РК-01).
  const maySetManager = can(actor, 'PROJECT_SET_MANAGER', ref);
  // Поручение по этой работе — руководителю, одним нажатием на форму с
  // выбранной работой (решение Р-731; поручения — Р-352). Правило то же, что
  // у выбора работы на «Поручениях»: любая работа, кроме отменённой, — по
  // завершённой бывает долг («Должники», Р-447).
  const mayInstruct = can(actor, 'ASSIGNMENT_CREATE') && !(PAYMENT_CLOSED_STATUSES as readonly string[]).includes(project.status);
  // Чек-лист вида работы — отдельным экраном со счётом отметок (Р-555):
  // руководителю, менеджеру работы и назначенному куратору.
  const checklist = (
    await checklistCounts(actor, [{ ...ref, serviceCode: project.serviceType.code }])
  ).get(project.id);
  const curatorList = maySetManager ? await curators(actor) : [];
  // Материалы берутся своей выборкой: она уже сужает и сами материалы, и
  // замечания по матрице прав, а `projectByCode` служит ещё четырём
  // экранам, и тянуть версии ради них было бы напрасной работой.
  const withMaterials = await projectMaterials(actor, decodeURIComponent(code));
  // Свои замечания, ждущие публикации: до неё клиент их не видит, и
  // эксперт должен понимать, что работа сделана, но ещё не дошла.
  const myPending = (withMaterials?.materials ?? []).reduce(
    (sum, material) =>
      sum +
      material.versions.reduce(
        (inner, version) =>
          inner +
          version.comments.filter(
            (comment) => comment.authorId === actor.id && comment.moderationStatus === 'PENDING',
          ).length,
        0,
      ),
    0,
  );

  // Оценка сопровождения (Р-565): клиенту завершённой работы, один раз.
  const rating = forClient ? await ratingFor(actor, { ...ref, status: project.status }) : null;

  // «Что подготовить» (Р-564): пока первый этап не согласован — кнопка со
  // счётом приложенного; клиенту — его перечень, сотруднику — отметки.
  const prepare = prepareList(project.serviceType.code);
  const prepareCount =
    prepare !== null && withMaterials !== null && prepareOpen(project)
      ? prepareStatus(prepare, withMaterials.materials.filter((material) => material.deletedAt === null))
      : null;

  const stages = project.stages;
  // Срок работы сорван — по правилу ответа «Сводки»: у идущей и
  // приостановленной, с планом и без; практике — числом дней в шапке и
  // под шкалой (решение Р-719). Клиенту и куратору — как прежде (Р-654).
  const practice = actor.role === 'MANAGER' || actor.role === 'HEAD';
  // «Обновить из документа» — исходные данные на утверждение (Р-561).
  const mayBrief = mayEdit && !closed && can(actor, 'PROJECT_EDIT', ref);
  // Второстепенные переходы практики стоят ссылками в «О работе» (Р-929).
  const aboutLinks: { href: string; label: string }[] = practice
    ? [
        ...(mayBrief ? [{ href: `/cabinet/projects/${encodeURIComponent(project.code)}/brief`, label: 'Обновить из документа' }] : []),
        ...(checklist === undefined
          ? []
          : [{ href: `/cabinet/projects/${encodeURIComponent(project.code)}/checklist`, label: `Чек-лист · ${checklist.done} из ${checklist.total}` }]),
        ...(prepareCount === null
          ? []
          : [
              {
                href: `/cabinet/projects/${encodeURIComponent(project.code)}/prepare`,
                label: `Что подготовить · приложено ${prepareCount.done} из ${prepareCount.total}`,
              },
            ]),
      ]
    : [];
  const workLateDays = practice && workDuePassed(project) ? daysPast(project.dueOn) : null;
  const done = stages.filter((stage) => stage.state === 'DONE').length;
  // Текущий этап — первый незавершённый; он и отвечает на вопрос «где работа».
  const current = stages.find((stage) => stage.state !== 'DONE') ?? null;
  // Клиенту у этапа на согласовании шкала называет одну дату — срок
  // согласования, а не срок этапа (решение Р-741; Р-290, Р-650).
  const approvalDue = current === null ? null : clientApprovalDue(current, forClient);
  // Форма «Ваша работа» (требование Э-06, решение Р-326). В закрытой
  // работе её нет; в поле «Этап» — этапы, открытые для загрузки. По
  // умолчанию — этап, где ход за куратором: «В работе» и не сдан
  // менеджеру; иначе текущий. «Без привязки к этапу» — явный выбор.
  const workRefusal = contributionRefusal(actor, project.status, null);
  const uploadStages = stages.filter(
    (stage) => contributionRefusal(actor, project.status, stage.state) === null,
  );
  const curatorStage =
    uploadStages.find((stage) => stage.state === 'IN_PROGRESS' && stage.handedOverAt === null) ??
    (current !== null && uploadStages.includes(current) ? current : null);
  const uploadStage = draft.stageId === 'none' ? '' : (draft.stageId ?? curatorStage?.id ?? '');
  // Свои версии с состоянием: что ждёт публикации, что опубликовано и что
  // отклонено с причиной — последние три по дате загрузки.
  const myVersions = (withMaterials?.materials ?? [])
    .flatMap((material) =>
      material.versions
        .filter((version) => version.uploadedById === actor.id && version.moderation !== null)
        .map((version) => ({ material, version })),
    )
    .sort((a, b) => b.version.uploadedAt.getTime() - a.version.uploadedAt.getTime());
  const myPendingVersions = myVersions.filter(({ version }) => version.moderation?.status === 'PENDING').length;
  const pendingParts = [
    myPendingVersions === 0
      ? null
      : `${myPendingVersions} ${plural(myPendingVersions, 'версия', 'версии', 'версий')}`,
    myPending === 0 ? null : `${myPending} ${plural(myPending, 'замечание', 'замечания', 'замечаний')}`,
  ].filter((part) => part !== null);
  // Действие клиента показывается только клиенту: загрузить материалы и
  // согласовать этап может лишь он, а эксперту и менеджеру та же фраза с
  // главной кнопкой читалась как задание им (решение Р-206).
  //
  // Ход клиента ищется на любом этапе, тем же перечнем, что у «Моих
  // работ»: прежде карточка смотрела только на первый незавершённый этап и
  // молчала, когда материалы ждал третий (решение Р-287). Перечень берёт
  // только действующие работы — у приостановленной и закрытой клиент
  // ничего не делает (Р-240).
  const yourTurn = forClient
    ? (await pendingActions(actor)).filter((stage) => stage.projectId === project.id)
    : [];
  const first = yourTurn[0] ?? null;
  const action =
    first === null
      ? null
      : first.clientUploadedAt !== null
        ? // Материалы приложены после просьбы менеджера — фраза о том, что
          // будет дальше, а не «от вас ждут» (решение Р-728).
          `${uploadedLine(first.title, formatDay(first.clientUploadedAt))}. ${UPLOADED_NEXT}`
      : [
          first.state === 'AWAITING_CLIENT'
            ? `От вас ждут материалы к этапу «${first.title}».`
            : `От вас ждут согласования этапа «${first.title}».`,
          // Срок согласования вместо срока этапа (Т-15, решение Р-290).
          first.state === 'IN_APPROVAL' && first.approvalDueOn !== null
            ? `Срок согласования — до ${formatDate(first.approvalDueOn)} включительно.`
            : first.dueOn === null
              ? null
              : `Срок этапа — ${formatDate(first.dueOn)}.`,
        ]
          .filter((part) => part !== null)
          .join(' ');
  // Следующее дело клиента по работе — ссылкой на его этап, а не «Ещё дел:
  // N.» без названия: второе дело клиент находил, только листая «План
  // работ» (решение Р-729).
  const second = yourTurn[1] ?? null;
  const more =
    second === null ? null : (
      <>
        {'Ещё: '}
        <a href={`/cabinet/stages/${second.id}`}>
          {second.clientUploadedAt !== null
            ? `материалы к этапу «${second.title}» приложены ${formatDay(second.clientUploadedAt)}`
            : second.state === 'AWAITING_CLIENT'
              ? `приложить материалы к этапу «${second.title}»`
              : `согласовать этап «${second.title}»`}
        </a>
        {second.clientUploadedAt !== null
          ? ''
          : second.state === 'IN_APPROVAL' && second.approvalDueOn !== null
            ? ` — до ${formatDate(second.approvalDueOn)}`
            : second.dueOn === null
              ? ''
              : ` — до ${formatDate(second.dueOn)}`}
        {yourTurn.length > 2 ? ` и ещё ${yourTurn.length - 2}` : ''}
        {'.'}
      </>
    );
  // Дела куратора по этой работе (решение Р-744; Р-329): подпись «Что
  // от вас ждут» — только при деле; когда ход за ним, панель ведёт на экран
  // дела, как клиента; у возврата менеджером или клиентом — дата и
  // причина тем же текстом, что на экране этапа.
  const myTasks = forExpert ? await curatorTasksData(actor, project.code) : [];
  const curatorTurn = forExpert ? curatorPanel(myTasks, current?.id ?? null, project.status) : null;
  const returnTask = myTasks.find((task) => task.kind === 'MANAGER_RETURN' || task.kind === 'CLIENT_RETURN') ?? null;
  const returnStage = returnTask === null ? undefined : stages.find((stage) => stage.id === returnTask.stageId);
  const clientReturn =
    returnTask?.kind === 'CLIENT_RETURN' && returnStage !== undefined ? await lastClientReturn(actor, returnStage.id) : null;
  const returnNote =
    returnTask === null || returnStage === undefined
      ? null
      : returnTask.kind === 'MANAGER_RETURN'
        ? returnStage.handbackAt === null
          ? null
          : { head: curatorReturnHead('MANAGER_RETURN', formatDay(returnStage.handbackAt)), body: returnStage.handbackReason }
        : clientReturn === null
          ? null
          : {
              head: curatorReturnHead('CLIENT_RETURN', formatDay(clientReturn.createdAt)),
              body: presentReturnText(actor, clientReturn),
            };
  const staff = !forClient;
  // Работа без этапов — заголовок шкалы, ответ и пустой план одной
  // таблицей по роли и состоянию работы (решение Р-742): у закрытой —
  // «Работа завершена» и «Этапов у работы нет», у новой «план
  // составляется» один раз, а ответ ведёт на «Что подготовить» (Р-564);
  // практике — «Плана нет» ссылкой на форму «Новый этап» (Р-743).
  const plan =
    stages.length === 0
      ? emptyPlan({
          viewer: forClient ? 'client' : forExpert ? 'curator' : 'practice',
          status: project.status,
          // Форма «Новый этап» — тому, кто заводит план (Р-743; Р-487).
          planHref: mayEditStages ? `/cabinet/projects/${encodeURIComponent(project.code)}?manage=1#manage` : null,
          prepare:
            forClient && prepareCount !== null
              ? {
                  done: prepareCount.done,
                  total: prepareCount.total,
                  href: `/cabinet/projects/${encodeURIComponent(project.code)}/prepare`,
                }
              : null,
        })
      : null;
  // Причина приостановки — под пометкой в шапке, а не только в истории и
  // письме; куратору — без причины, как в его письмах (УК-13, Р-379; Р-328).
  // Список событий — от новых к старым.
  const pauseReason = pauseReasonOf(project.status, project.events, forExpert);

  // Клиенту план от трёх этапов — целиком, без прокрутки внутри плитки
  // (Р-1079). У сотрудников в плане кнопки и правка этапов, он вдвое длиннее
  // переписки: там прежний порядок (Р-918).
  const planWhole = forClient && stages.length >= 3;
  const roadmap: RoadmapItem[] = stages.map((stage, index) => ({
    id: stage.id,
    title: stage.title,
    state: stage.state as StageStateKey,
    dueOn: formatDate(stage.dueOn),
    // Клиенту у этапа на согласовании и в плане одна дата — срок
    // согласования, как на шкале и в шапке этапа (решение Р-741).
    dueText: (() => {
      const approval = clientApprovalDue(stage, forClient);
      return approval === null ? null : approvalDueLabel(formatDate(approval) ?? '');
    })(),
    late: daysPast(clientApprovalDue(stage, forClient) ?? stage.dueOn) !== null,
    href: `/cabinet/stages/${stage.id}`,
    // Причину «ждём материалы» менеджер пишет клиенту: куратору пометка
    // шкалы её не показывает (Р-414, Р-522).
    note: stage.state === 'AWAITING_CLIENT' ? presentClientReason(actor, stage.blockedReason) : null,
    // Суть выполнения этапа пишет куратор; клиенту она отвечает на вопрос
    // «что здесь делают», не заставляя открывать этап (решение Р-190).
    summary: stage.summary,
    // План работ составляет куратор, и правит он его здесь же: уходить за
    // этим на отдельный экран ради одной строки незачем.
    edit: mayEditStages ? (
      <>
      <Form action={saveStage}>
        <input type="hidden" name="stageId" value={stage.id} />
        <input type="hidden" name="code" value={project.code} />
        {/* Отметка прочитанной правки: чужая правка не затирается (УМ-11, Р-360). */}
        <input type="hidden" name="updatedAt" value={stage.updatedAt.toISOString()} />
        <Field
          label="Название этапа"
          name="title"
          scope={stage.id}
          required
          defaultValue={stage.title}
        />
        <Field
          label="Суть выполнения"
          name="summary"
          scope={stage.id}
          multiline
          defaultValue={stage.summary ?? ''}
          hint="Что делается на этапе и чем он заканчивается. Видно клиенту."
        />
        <Field
          label="Срок этапа"
          name="dueOn"
          scope={stage.id}
          type="date"
          defaultValue={stage.dueOn?.toISOString().slice(0, 10) ?? ''}
        />
        {/* Смена срока — с причиной для клиента (М-15, Р-302). */}
        <Field
          label="Причина переноса срока"
          name="reason"
          scope={stage.id}
          hint="Нужна, только если срок меняется: клиент получит её письмом."
        />
        <FormActions>
          <Button tone="quiet">Сохранить этап</Button>
        </FormActions>
      </Form>
      {/* Состав плана: перестановка и удаление не начатого этапа
          (требование М-11, решение Р-303). */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
        {index > 0 ? (
          <Form action={shiftStage} inline>
            <input type="hidden" name="stageId" value={stage.id} />
            <input type="hidden" name="code" value={project.code} />
            <input type="hidden" name="direction" value="up" />
            <Button tone="quiet">Выше</Button>
          </Form>
        ) : null}
        {index < stages.length - 1 ? (
          <Form action={shiftStage} inline>
            <input type="hidden" name="stageId" value={stage.id} />
            <input type="hidden" name="code" value={project.code} />
            <input type="hidden" name="direction" value="down" />
            <Button tone="quiet">Ниже</Button>
          </Form>
        ) : null}
        {stage.state === 'NOT_STARTED' ? (
          <Form action={dropStage} inline>
            <input type="hidden" name="stageId" value={stage.id} />
            <input type="hidden" name="code" value={project.code} />
            <Button tone="quiet">Удалить этап</Button>
          </Form>
        ) : null}
      </div>
      </>
    ) : undefined,
  }));

  // Счётчик берётся у полного перечня: колонка показывает дюжину, и
  // число, снятое с неё, врало бы у работы с тринадцатью материалами.
  const materialCount = withMaterials?.materials.length ?? 0;
  // Строка исхода после одобрения заявки и «Нового заказа» (решение
  // Р-725): кто менеджер, ушло ли ему уведомление (не обещая письма,
  // которого не будет, — Р-163, Р-267), где файлы и что дальше. Признак у
  // работы, заведённой раньше окна исхода (час), ничего не выводит.
  const createdShown =
    created !== undefined &&
    errorId === undefined &&
    !forClient &&
    !forExpert &&
    inOutcomeWindow(project.createdAt);
  const selfManaged = project.managerId === actor.id;
  const createdLine = createdShown
    ? workCreatedLine({
        manager: selfManaged ? null : project.manager.fullName,
        fate: selfManaged
          ? 'none'
          : await noticeFate(project.managerId, 'CURATOR_ASSIGNED', `project:${project.id}:curator-assigned:${project.managerId}:`),
        files: materialCount === 0 ? null : created === 'lead' ? 'lead' : 'order',
      })
    : null;
  // «Дальше» — ссылками на те же кнопки, что под названием (Р-487).
  // Договор, уже внесённый «Новым заказом», в «Дальше» не зовёт.
  const contractDue =
    createdLine !== null && can(actor, 'PAYMENT_EDIT', ref) && (await projectContract(actor, project.id)) === null;
  const createdNext = [
    mayEdit && !closed
      ? { what: 'срок', label: 'Редактировать заказ', href: `/cabinet/projects/${encodeURIComponent(project.code)}/order#due` }
      : null,
    contractDue
      ? { what: 'договор', label: 'Оплаты и документы', href: `/cabinet/projects/${project.code}/payments` }
      : null,
    mayAssign && project.expertId === null
      ? { what: 'куратор', label: 'Назначить куратора', href: `/cabinet/projects/${encodeURIComponent(project.code)}?manage=1#manage-expert` }
      : null,
  ].filter((step) => step !== null);
  const materials: MaterialRow[] = (withMaterials?.materials ?? [])
    .slice(0, MATERIALS_IN_COLUMN)
    .map((material) => {
      const latest = material.versions[0] ?? null;
      return {
        id: material.id,
        title: material.title,
        stageTitle: material.stage === null ? null : `этап ${material.stage.position}`,
        versionNumber: latest?.number ?? null,
        size: latest === null ? null : formatSize(latest.sizeBytes),
        uploadedAt: latest === null ? null : formatDay(latest.uploadedAt),
        comments: latest?.comments.length ?? 0,
        href: latest === null ? null : `/cabinet/files/${latest.id}`,
      };
    });

  const executors = await executorNames(
    actor,
    project.events
      .filter((event) => event.kind === 'EXPERT_ASSIGNED')
      .map((event) => (event.payload as { expertId?: unknown } | null)?.expertId)
      .filter((id): id is string => typeof id === 'string'),
  );
  // Документы оплат в истории — с названием транша; события о документах
  // скрытых траншей не показываются (требование Т-19, решение Р-315).
  const documents = await paymentDocumentLines(actor, project.id);
  const documentOf = (payload: unknown): string | null => {
    const id = (payload as { materialId?: unknown } | null)?.materialId;
    return typeof id === 'string' ? id : null;
  };
  const events = project.events
    .filter((event) => !forClient || !CLIENT_HIDDEN_EVENTS.has(event.kind))
    .filter((event) => event.kind !== 'VERSION_UPLOADED' || !documents.hidden.has(documentOf(event.payload) ?? ''))
    .map((event) => ({
      id: event.id,
      line:
        (event.kind === 'VERSION_UPLOADED' ? documents.lines.get(documentOf(event.payload) ?? '') : undefined) ??
        eventLine(
          event.kind,
          event.payload,
          project.stages,
          withMaterials?.materials ?? [],
          staff,
          actor,
          executors,
        ),
      at: `${formatDay(event.createdAt)}, ${formatTime(event.createdAt)}`,
      who:
        event.actor === null
          ? null
          : authorName(event.actor, actor, event.actorId ?? undefined),
    }));

  // «Деньги по заказу» — тому, кто ведёт деньги работы: руководителю и
  // менеджеру своей работы (запрос владельца 13.11.2026, Р-870, Р-871).
  // Числа — строкой в шапке, кнопка ведёт к записи поступления на экране
  // оплат: отдельным блоком карточки они не стоят — у менеджера их уже
  // пять, предел Р-183. Клиенту и куратору не строится ничего.
  const mayMoney = can(actor, 'PAYMENT_EDIT', ref);
  const moneyContract = mayMoney ? await projectContract(actor, project.id) : null;
  const moneyFigures =
    moneyContract === null ? null : orderBalance(project.status, moneyContract.totalAmount, moneyContract.tranches);

  // Заявка, из которой заведена работа, — только практике (П-3, решение
  // Р-763): клиенту после одобрения номер заявки не показывается.
  const fromLead = practice ? await projectLead(actor, project.id) : null;

  // Обезличенный профиль куратора — клиенту, с назначения куратора, до
  // согласования Задания и оплаты (П-1, решение Р-764): свёрткой внутри
  // «О работе», а не новым блоком (Р-183). Число завершённых работ с
  // куратором считает кабинет.
  const curatorDone = forClient && project.expert !== null ? await curatorDoneCount(actor, project.expert.id) : null;

  // Короткое описание работы. На виду остаётся название и срок, остальное
  // — под раскрытием: тема, тип сопровождения, куратор, суть задачи и
  // последние слова сторон (требование заказчика, решение Р-190).
  //
  // Тип работы часто и есть её название — у всего, что перенесено из книги
  // заказов; тема тоже нередко повторяет название другими словами. Ни то,
  // ни другое не печатается дважды. Работа без темы строки «Тема» не
  // получает: подпись стояла с пустым значением (решение Р-652).
  const about = [
    project.title === project.serviceType.name
      ? null
      : { term: 'Тип сопровождения', value: project.serviceType.name },
    project.topic === null || project.topic === project.title ? null : { term: 'Тема', value: project.topic },
    { term: 'Срок работы', value: formatDate(project.dueOn) ?? 'не назначен' },
    // Клиент — практике: прежде его ФИО стояло только в свёрнутом
    // «Управлении работой» внизу экрана (решение Р-748).
    practice ? { term: 'Клиент', value: project.client.fullName } : null,
    // Ссылкой на карточку заявки: там первое обращение и вложения.
    fromLead === null
      ? null
      : {
          term: 'Источник',
          value: (
            <a className="cab-mark" href={`/cabinet/manage/leads/${fromLead.id}`}>
              {`Из заявки ${leadNumberLabel(fromLead.number)} от ${formatDay(fromLead.createdAt)}`}
            </a>
          ),
        },
    // Менеджер — с регалиями, но только практике: клиенту имя менеджера не
    // показывается (Э-01, ответ ОЭ-3б). Куратор — регалиями без ФИО и
    // контактов; пустые части не выводятся (требование Т-11, Р-297).
    // Куратору — и почта менеджера: вопрос по заданию задаётся письмом
    // (требование Э-12, ответ С-4, решение Р-331).
    forClient
      ? null
      : {
          term: 'Менеджер',
          // Почта — ссылкой: письмо одним нажатием (решение Р-749).
          value: forExpert ? (
            <>
              {`${curatorLine(project.manager)} · `}
              <a className="cab-mark" href={managerMailHref(project.manager.email)}>
                {project.manager.email}
              </a>
            </>
          ) : (
            curatorLine(project.manager)
          ),
        },
    // Практике — куратор по имени, с ролью в работе и отметкой о договоре
    // поручения (требование М-16, решение Р-298); клиенту и самому куратору —
    // «Куратор» и регалии при любой роли (Э-01, ответ ОЭ-3а).
    project.expert === null
      ? null
      : {
          term: 'Куратор',
          value:
            actor.role === 'MANAGER' || actor.role === 'HEAD'
              ? `${project.expert.fullName} · ${expertRoleLabel(project.expertRole).toLowerCase()}${project.expert.expertProfile?.ndaSignedAt == null ? ' · без договора поручения' : ''}`
              : expertLine(project.expert.expertProfile) || 'назначен',
        },
    expertContacts.length === 0
      ? null
      : {
          term: 'Связь с куратором',
          value: expertContacts
            .map(
              (contact) =>
                `${contactLabelFor('EXPERT', contact.kind, CONTACT_LABEL)}${contact.value === null ? '' : ` — ${contact.value}`}` +
                `${contact.preferred ? ' (предпочтительный)' : ''}${contact.note === null ? '' : `, ${contact.note}`}`,
            )
            .join('; '),
        },
  ].filter((row) => row !== null);

  // Строка книги заказов, из которой заведена работа, — как записана в
  // книге, со статусом и сроком словами (решение Р-269).
  const bookRow = staff ? await bookRowOf(actor, project.id) : null;
  const bookFacts =
    bookRow === null
      ? []
      : [
          { term: 'Дата заказа', value: formatDate(bookRow.orderDate) ?? '—' },
          { term: 'Заказчик (ФИО)', value: bookRow.customer || '—' },
          { term: 'Тип работы', value: bookRow.type || '—' },
          { term: 'Описание работы', value: bookRow.description || '—' },
          {
            term: 'Дедлайн',
            value:
              /^\d{4,6}(\.\d+)?$/u.test(bookRow.deadline) && bookRow.deadlineDate !== null
                ? (formatDate(bookRow.deadlineDate) ?? bookRow.deadline)
                : bookRow.deadline || '—',
          },
          { term: 'Стоимость', value: formatAmount(bookRow.cost) },
          { term: 'Оплачено', value: formatAmount(bookRow.paid) },
          { term: 'Доля оплаты', value: paidShare(bookRow) ?? '—' },
          { term: 'Статус в книге', value: bookRow.status || '—' },
          { term: 'Источник', value: `${bookRow.fileName}, строка ${bookRow.rowNumber}` },
        ];

  // Последнее слово каждой стороны: на чём разговор остановился, видно, не
  // уходя в переписку. Эксперту переписка закрыта, и здесь её тоже нет.
  const fromClient = thread.filter((message) => message.author.role === 'CLIENT');
  const fromStaff = thread.filter((message) => message.author.role !== 'CLIENT');
  // Когда колонка переписки стоит на этом же экране, последние слова в
  // «О работе» повторяли её дословно: одна реплика читалась дважды
  // (решение Р-206). Остаются они там, где переписки на экране нет.
  const lastWords = (mayWrite ? [] : [
    fromClient[fromClient.length - 1] ?? null,
    fromStaff[fromStaff.length - 1] ?? null,
  ])
    .filter((message) => message !== null)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  const worksHref = forClient ? '/cabinet/projects?state=all' : '/cabinet/projects';

  return (
    <Shell actor={actor} current="/cabinet/projects" board listHref={forClient ? '/cabinet/projects?state=all' : undefined}>
      {/* Шапка заказа — одной полосой. Прежде код, название и тема занимали
          три яруса и 154 пикселя: на панели это четверть места, отведённого
          колонкам (решение Р-169). Нижний отступ — у самой шапки: отказ
          и исход вставали вплотную к ряду кнопок (решение Р-709). */}
      <ScreenTop style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        {/* Код работы с экранов убран (решение Р-189): человеку он
            ничего не сообщает, а взгляд цепляет первым. */}
        {/* Возврат к перечню — как у вложенных экранов работы: у карточки
            его не было, и к перечню вёл только пункт меню (решение Р-895).
            Клиенту — перечень целиком: без отбора «Мои работы» единственной
            работы ведут обратно на эту карточку (Р-311). */}
        <a
          className="cab-mark"
          href={worksHref}
          style={{ fontFamily: MONO, fontSize: 13, lineHeight: 1.4 }}
        >
          {menuLabel(actor, '/cabinet/projects') ?? 'Работы'}
        </a>
        <Heading level={1} size={2}>
          {project.title}
        </Heading>
        {/* Состояние печатается, только когда работа не действует: у
            действующей оно подразумевается (решение Р-223). */}
        {project.status === 'ACTIVE' ? null : (
          <Chip>{PROJECT_STATUS_LABEL[project.status]}</Chip>
        )}
        {project.dueOn === null ? null : (
          <span
            style={{
              marginLeft: 'auto',
              fontFamily: MONO,
              fontSize: 13,
              lineHeight: 1.4,
              color: 'var(--pd-ink-muted)',
            }}
          >
            срок — {formatDate(project.dueOn)}
            {workLateDays === null ? null : ` · прошёл ${workLateDays} ${plural(workLateDays, 'день', 'дня', 'дней')}`}
          </span>
        )}
        {pauseReason === null ? null : (
          <Text muted size={13} style={{ flexBasis: '100%', margin: 0 }}>
            {`Причина приостановки: ${pauseReason}`}
          </Text>
        )}
        {/* Правка карточки, куратор и менеджер — на виду, а не только в
            свёрнутом «Управлении работой» в конце экрана: руководитель их
            не находил (замечание владельца 08.10.2026, решение Р-487). */}
        {mayEdit || mayMoney || mayAssign || maySetManager || mayInstruct || (!practice && (checklist !== undefined || prepareCount !== null)) ? (
          <div style={{ flexBasis: '100%', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {/* Заказ правится одним экраном — карточка, вид, срок, сумма,
                состояние и клиент — и у закрытой работы: закрытость
                запрещает этапы, а не учёт (запрос владельца 13.11.2026,
                решение Р-872). */}
            {mayEdit ? (
              <ButtonLink href={`/cabinet/projects/${encodeURIComponent(project.code)}/order`}>
                Редактировать заказ
              </ButtonLink>
            ) : null}
            {/* Деньги заказа — на виду и у закрытой работы: закрытость
                запрещает этапы, а не учёт (Р-871). */}
            {mayMoney ? (
              <ButtonLink href={`/cabinet/projects/${encodeURIComponent(project.code)}/payments#money`}>
                Оплаты и документы
              </ButtonLink>
            ) : null}
            {/* Исходные данные на утверждение — документом (Р-561). */}
            {/* У менеджера и руководителя второстепенные переходы —
                «Обновить из документа», «Чек-лист», «Что подготовить» —
                стоят ссылками в «О работе»: семь кнопок одного веса в два
                ряда не выделяли главного (аудит 15.11.2026, В-5; ответ
                владельца 15.11.2026; решение Р-929). Клиенту и куратору
                кнопки остаются: у них это одно-два действия. */}
            {!practice && mayBrief ? (
              <ButtonLink href={`/cabinet/projects/${encodeURIComponent(project.code)}/brief`}>Обновить из документа</ButtonLink>
            ) : null}
            {mayAssign ? (
              <ButtonLink href={`/cabinet/projects/${encodeURIComponent(project.code)}?manage=1#manage-expert`}>
                {project.expertId === null ? 'Назначить куратора' : 'Сменить куратора'}
              </ButtonLink>
            ) : null}
            {maySetManager ? (
              <ButtonLink href={`/cabinet/projects/${encodeURIComponent(project.code)}?manage=1#manage-manager`}>
                Сменить менеджера
              </ButtonLink>
            ) : null}
            {mayInstruct ? (
              <ButtonLink href={`/cabinet/manage/assignments?project=${encodeURIComponent(project.code)}#new`}>
                Поручить
              </ButtonLink>
            ) : null}
            {practice || checklist === undefined ? null : (
              <ButtonLink href={`/cabinet/projects/${encodeURIComponent(project.code)}/checklist`}>
                {`Чек-лист · ${checklist.done} из ${checklist.total}`}
              </ButtonLink>
            )}
            {practice || prepareCount === null ? null : (
              <ButtonLink href={`/cabinet/projects/${encodeURIComponent(project.code)}/prepare`}>
                {forClient
                  ? `Что подготовить · ${prepareCount.done} из ${prepareCount.total}`
                  : `Что подготовить · приложено ${prepareCount.done} из ${prepareCount.total}`}
              </ButtonLink>
            )}
          </div>
        ) : null}
        {mayMoney ? (
          <Text muted size={13} style={{ flexBasis: '100%', margin: 0, fontVariantNumeric: 'tabular-nums' }}>
            {orderMoneyLine(moneyFigures)}
          </Text>
        ) : null}
      </ScreenTop>
      {/* Причина отказа переписки — у её формы; без формы на экране — здесь
          (решение Р-722). */}
      <ActionError id={errorId} unplaced={mayWrite ? [] : ['message']} />
      {/* Исход «Обновить из документа» (Р-561): блок исхода в счёт пяти
          не входит (Р-253). */}
      {briefApplied === undefined ? null : <Outcome>Карточка обновлена из документа, документ приложен к работе.</Outcome>}
      {rated === undefined || rating?.score === null || rating === null ? null : (
        <Outcome>{`Спасибо за оценку: ${rating.score} из 5.`}</Outcome>
      )}
      {createdLine === null ? null : (
        <Outcome id={OUTCOME_ANCHOR}>
          {createdLine}
          {createdNext.length === 0 ? null : (
            <>
              {' Дальше: '}
              {createdNext.map((step, index) => (
                <span key={step.label}>
                  {`${index === 0 ? '' : ', '}${step.what} — «`}
                  <a href={step.href} style={OUTCOME_LINK}>
                    {step.label}
                  </a>
                  {'»'}
                </span>
              ))}
              .
            </>
          )}
        </Outcome>
      )}
      {doneText === null ? null : <Outcome id={OUTCOME_ANCHOR}>{doneText}</Outcome>}
      {created === undefined && doneFlag === undefined ? null : <DropFlag names={OUTCOME_FLAGS} />}
      <Disclosure title="О работе">
        {/* Второстепенные переходы практики — ссылками (решение Р-929). */}
        {aboutLinks.length === 0 ? null : (
          <ul
            style={{
              margin: '0 0 14px',
              padding: 0,
              listStyle: 'none',
              display: 'flex',
              flexWrap: 'wrap',
              columnGap: 20,
              rowGap: 0,
            }}
          >
            {aboutLinks.map((link) => (
              <li key={link.href}>
                <a className="cab-mark" href={link.href} style={ABOUT_LINK}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        )}
        <dl style={{ margin: 0, display: 'grid', gap: 10 }}>
          {/* Подпись и значение — строкой, пока значению хватает места, и
              одно под другим на телефоне, как на карточке заявки (Р-217):
              сетка отдавала значению на 390 px 128 px, и слова рвались
              посередине (Р-694). */}
          {about.map((row) => (
            <div key={row.term} style={{ display: 'flex', flexWrap: 'wrap', columnGap: 14, rowGap: 2 }}>
              <dt style={{ margin: 0, flex: '0 0 170px', minWidth: 0 }}>
                <Text muted size={13}>
                  {row.term}
                </Text>
              </dt>
              <dd style={{ margin: 0, flex: '1 1 220px', minWidth: 0 }}>
                <Text size={14}>{row.value}</Text>
              </dd>
            </div>
          ))}
        </dl>
        {!forClient || project.expert === null ? null : (
          <CuratorProfileFold profile={project.expert.expertProfile} done={curatorDone} style={{ marginTop: 14 }} />
        )}
        {project.summary === null ? null : (
          <Text size={14} style={{ marginTop: 14 }}>
            {project.summary}
          </Text>
        )}
        {lastWords.length === 0 ? null : (
          <div
            style={{
              marginTop: 14,
              paddingTop: 14,
              borderTop: '1px solid var(--pd-divider)',
              display: 'grid',
              gap: 12,
            }}
          >
            {lastWords.map((message) => (
              <div key={message.id}>
                <Text muted size={13}>
                  {authorName(message.author, actor, message.authorId)} ·{' '}
                  {formatDay(message.createdAt)}, {formatTime(message.createdAt)}
                </Text>
                <Text size={14} style={{ marginTop: 2 }}>
                  {message.body}
                </Text>
              </div>
            ))}
          </div>
        )}
        {/* Строка книги заказов — частью «О работе», а не отдельным блоком:
            у работы из книги их было шесть (УМ-01, Р-372; Р-183, Р-269). */}
        {bookRow === null ? null : (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--pd-divider)' }}>
            <Text muted size={13} style={{ marginBottom: 10 }}>
              {`Строка книги заказов — как в книге на ${formatDay(bookRow.appliedAt)}`}
            </Text>
            <dl style={{ margin: 0, display: 'grid', gap: 10 }}>
              {/* Строкой с переносом, как «О работе» выше (Р-694). */}
              {bookFacts.map((row) => (
                <div key={row.term} style={{ display: 'flex', flexWrap: 'wrap', columnGap: 14, rowGap: 2 }}>
                  <dt style={{ margin: 0, flex: '0 0 170px', minWidth: 0 }}>
                    <Text muted size={13}>
                      {row.term}
                    </Text>
                  </dt>
                  <dd style={{ margin: 0, flex: '1 1 220px', minWidth: 0 }}>
                    <Text size={14}>{row.value}</Text>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </Disclosure>

      <ProgressPanel
          style={{ marginTop: 16, marginBottom: 20 }}
          done={done}
          total={stages.length}
          current={
            current === null
              ? null
              : { title: current.title, state: current.state as StageStateKey, handedOverAt: current.handedOverAt ?? null }
          }
          stageDueOn={current === null ? null : formatDate(current.dueOn)}
          projectDueOn={formatDate(project.dueOn)}
          // Практике этап приостановленной или закрытой работы сорванным не
          // помечается — то же правило, что у ответа «Сводки» (Р-719).
          stageLate={current !== null && daysPast(current.dueOn) !== null && (!practice || project.status === 'ACTIVE')}
          projectLate={practice ? workLateDays !== null : current !== null && daysPast(project.dueOn) !== null}
          projectLateDays={workLateDays}
          emptyTitle={plan?.title}
          emptyTitleHref={plan?.titleHref}
          approvalDueOn={formatDate(approvalDue)}
          approvalLate={daysPast(approvalDue) !== null}
          staff={staff}
          action={action ?? curatorTurn?.action ?? plan?.answer ?? null}
          actionHref={first === null ? (curatorTurn?.href ?? plan?.actionHref ?? null) : `/cabinet/stages/${first.id}`}
          actionLabel={first === null ? (curatorTurn?.label ?? plan?.actionLabel ?? undefined) : undefined}
          more={more}
          waiting={forClient ? first !== null : undefined}
          projectStatus={project.status}
          // Клиент и исполнитель под шкалой — у практики: одноимённые
          // работы различаются без раскрытия свёрток (Р-748; М-16, ОМ-23).
          client={practice ? staffClientLine(project.client.fullName) : null}
          executor={
            actor.role === 'MANAGER' || actor.role === 'HEAD'
              ? staffExpertLine(project.expert, project.expertNameRaw)
              : null
          }
          turnViewer={
            actor.role === 'EXPERT'
              ? 'expert'
              : actor.role === 'HEAD' && project.managerId !== actor.id
                ? 'foreign-head'
                : 'curator'
          }
          hasExpert={project.expertId !== null || project.expertNamed}
        />

      {/* Две колонки, а не три: колонка «Материалы» с панели снята по
          требованию заказчика, а по горизонтали помещается не более двух
          плашек — иначе они ужимаются и наезжают (решение Р-189).
          Материалы никуда не делись: у них свой экран, и на него ведёт
          строка под планом работ. */}
      <Board columns={2}>
        <BoardColumn
          follow={!planWhole}
          // Р-1079: клиенту план от трёх этапов виден целиком, высоту ряда
          // задаёт он, а переписка берёт её себе.
          flow={planWhole}
          // Р-1075: предел в три этапа — только когда этапов три и больше;
          // короткий план встаёт по высоте соседней колонки.
          followMin={roadmap.length >= 3 ? BOARD_FOLLOW_MIN : 0}
          title="План работ"
          href={`/cabinet/projects/${project.code}/materials`}
          hrefLabel={
            materialCount === 0
              ? 'материалы'
              : `материалы · ${materialCount}`
          }
          // Договор и акты клиент находит здесь, а не через переписку; у
          // сотрудников экран оплат — в «Управлении работой» (решение Р-280).
          extra={
            forClient && can(actor, 'CONTRACT_VIEW', ref)
              ? { href: `/cabinet/projects/${project.code}/payments`, label: 'Оплаты и документы' }
              : undefined
          }
        >
          <Roadmap items={roadmap} staff={staff} empty={plan?.roadmap} />
        </BoardColumn>

        {mayWrite ? (
          <BoardColumn
            follow={planWhole}
            title={forClient ? 'Переписка с менеджером' : 'Переписка с клиентом'}
            // «вся переписка» и «вся · N новых» открывают экран у поля
            // ответа, последние сообщения — над ним; порядок ленты и
            // «Показать ранние сообщения» прежние (решение Р-740).
            href={`/cabinet/projects/${project.code}/messages#body`}
            hrefLabel={
              unread > 0
                ? `вся · ${unread} ${plural(unread, 'новое', 'новых', 'новых')}`
                : 'вся переписка'
            }
            // Новое во внутренней ветке — ссылкой рядом, на её вкладку
            // (решение Р-739).
            extra={
              internalNew > 0
                ? {
                    href: `/cabinet/projects/${project.code}/messages?tab=internal#body`,
                    label: `внутренняя · ${internalNew} ${plural(internalNew, 'новое', 'новых', 'новых')}`,
                  }
                : // Новое от куратора — так же, ссылкой на его вкладку (Р-935).
                  curatorNew > 0
                  ? {
                      href: `/cabinet/projects/${project.code}/messages?tab=curator#body`,
                      label: `куратор · ${curatorNew} ${plural(curatorNew, 'новое', 'новых', 'новых')}`,
                    }
                  : undefined
            }
            anchor="end"
            // Р-1075: пустая переписка — строка над формой, без поля в 200 px.
            bodyMin={thread.length === 0 ? 72 : 200}
            footer={
              <div id="message">
                {/* Отказ — у формы, набранное — в поле (решение Р-722). */}
                <ActionError id={errorId} slot="message" />
                <Form action={postMessage} inline>
                  <input type="hidden" name="projectId" value={project.id} />
                  <input type="hidden" name="code" value={project.code} />
                  {/* Отправив отсюда, человек остаётся на экране заказа. */}
                  <input type="hidden" name="back" value="project" />
                  {/* Сотрудникам поле и кнопка называют адресата — клиента
                      (решение Р-726); клиенту подписи прежние. */}
                  <Field
                    label={forClient ? 'Сообщение' : 'Сообщение клиенту'}
                    name="body"
                    required
                    labelHidden
                    maxLength={MESSAGE_MAX}
                    placeholder={forClient ? 'Написать менеджеру' : 'Написать клиенту'}
                    minWidth={140}
                    defaultValue={draft.body}
                    describedBy="message-limit"
                  />
                  <Button>{forClient ? 'Отправить' : messageFormTexts(actor.role, 'client').button}</Button>
                </Form>
                {/* Предел — строкой под рядом: подсказка под полем сбила бы
                    ряд «поле — кнопка». */}
                <Text id="message-limit" muted size={13} style={{ marginTop: 6 }}>
                  {`До ${MESSAGE_MAX.toLocaleString('ru-RU')} знаков; файлы — в материалах работы.`}
                </Text>
              </div>
            }
          >
            <Thread
              dense
              messages={thread}
              viewer={actor}
              flagContacts={can(actor, 'COMMENT_MODERATE', ref)}
              empty={forClient ? 'Переписки пока нет — напишите менеджеру.' : 'Переписки пока нет.'}
            />
          </BoardColumn>
        ) : forExpert ? (
          /* У эксперта переписки нет по устройству (решение Р-150), и
             правая половина панели пустовала. Теперь там его работа:
             что от него ждут, к какому сроку, что ушло на модерацию и
             форма нового материала (решение Р-200). */
          <BoardColumn
            title="Ваша работа"
            href="/cabinet/payout"
            hrefLabel="вознаграждение"
            // Вопрос менеджеру — в кабинете, а не письмом из почты (Н-6,
            // решение Р-935).
            extra={
              mayCuratorThread
                ? {
                    href: `/cabinet/projects/${project.code}/messages#body`,
                    label:
                      curatorNew > 0
                        ? `вопрос менеджеру · ${curatorNew} ${plural(curatorNew, 'новое', 'новых', 'новых')}`
                        : 'вопрос менеджеру',
                  }
                : undefined
            }
            footer={
              mayUpload && workRefusal === null ? (
                <Form action={uploadMaterialWithNote} encType="multipart/form-data">
                  <input type="hidden" name="projectId" value={project.id} />
                  <input type="hidden" name="code" value={project.code} />
                  <Field
                    label="Название материала"
                    name="title"
                    maxLength={300}
                    required
                    placeholder="Глава 2 диссертации"
                    defaultValue={draft.title ?? ''}
                  />
                  <Select label="Этап" name="stageId" defaultValue={uploadStage}>
                    {uploadStages.map((stage) => (
                      <option key={stage.id} value={stage.id}>
                        {`Этап ${stage.position}: ${stage.title}`}
                      </option>
                    ))}
                    <option value="">Без привязки к этапу</option>
                  </Select>
                  <FileField label="Файл" name="file" required />
                  <Field
                    label="Пояснение"
                    name="note"
                    multiline
                    placeholder="Что сделано в этой редакции и на что смотреть в первую очередь"
                    hint="Пояснение уходит замечанием к версии: клиент увидит его после публикации менеджером."
                    defaultValue={draft.note ?? ''}
                  />
                  <FormActions>
                    <Button>Приложить материал</Button>
                  </FormActions>
                </Form>
              ) : workRefusal !== null && mayUpload ? (
                <Text muted size={14}>
                  {workRefusal}.
                </Text>
              ) : undefined
            }
          >
            <div style={{ display: 'grid', gap: 14 }}>
              <div>
                {/* «Что от вас ждут» — только когда по работе есть дело
                    куратора: при ходе клиента или менеджера подпись
                    противоречила панели хода (решение Р-744). */}
                <Mono>{myTasks.length > 0 ? 'Что от вас ждут' : 'Описание текущего этапа'}</Mono>
                {returnNote === null ? null : (
                  <div style={{ marginTop: 8 }}>
                    <Notice tone="quiet">
                      {returnNote.head}
                      {returnNote.body === null ? null : (
                        <span style={{ display: 'block', marginTop: 6, whiteSpace: 'pre-wrap' }}>{returnNote.body}</span>
                      )}
                    </Notice>
                  </div>
                )}
                <Text size={15} style={{ marginTop: 6 }}>
                  {current === null
                    ? stages.length === 0
                      ? // У закрытой работы плана не будет (Р-742, Р-206).
                        closed
                        ? 'Новых заданий по этой работе нет.'
                        : 'План работ ещё не заведён: этапы и задание назначит менеджер.'
                      : 'Все этапы закрыты — новых заданий по этой работе нет.'
                    : (current.summary ?? (
                        // Вопрос менеджеру — в кабинете, в ветке «куратор —
                        // менеджер» (решение Р-935); прежде — письмом из
                        // почтовой программы (Р-749).
                        <>
                          {'Менеджер не описал этап: спросите его — '}
                          <a href={`/cabinet/projects/${project.code}/messages#body`}>написать менеджеру</a>
                          .
                        </>
                      ))}
                </Text>
                {current === null ? null : (
                  <Text muted size={13} style={{ marginTop: 6 }}>
                    {`Этап ${current.position}: ${current.title} · ${stageLabel(current.state as StageStateKey, true)}`}
                  </Text>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: 18,
                  flexWrap: 'wrap',
                  fontFamily: SANS,
                  fontSize: 13,
                  lineHeight: 1.5,
                  color: 'var(--pd-ink-muted)',
                }}
              >
                {current?.dueOn == null ? null : (
                  <span>
                    срок этапа — {formatDate(current.dueOn)}
                    {daysPast(current.dueOn) === null ? '' : ' · прошёл'}
                  </span>
                )}
                {project.dueOn === null ? null : <span>срок работы — {formatDate(project.dueOn)}</span>}
                <span>
                  {materialCount} {plural(materialCount, 'материал', 'материала', 'материалов')}
                </span>
                {myPayout === null ? null : (
                  <span>
                    {`Вознаграждение по этой работе: начислено ${formatAmount(myPayout.accrued)} · выплачено ${formatAmount(myPayout.paid)}`}
                  </span>
                )}
              </div>

              <div>
                <Mono>Ваши версии и замечания</Mono>
                <Text size={14} style={{ marginTop: 6 }}>
                  {pendingParts.length === 0
                    ? 'Версий и замечаний, ждущих публикации, нет.'
                    : `Ждут публикации менеджером: ${pendingParts.join(' и ')}. До неё клиент их не видит.`}
                </Text>
                {myVersions.length === 0 ? null : (
                  <ul style={{ margin: '8px 0 0', padding: 0, listStyle: 'none', display: 'grid', gap: 4 }}>
                    {myVersions.slice(0, 3).map(({ material, version }) => (
                      <li key={version.id}>
                        <Text muted size={13}>
                          {`${material.title} · v${version.number} — ${versionState(version.moderation)}`}
                        </Text>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {current === null ? null : (
                <div>
                  <ButtonLink href={`/cabinet/stages/${current.id}`}>Открыть текущий этап</ButtonLink>
                </div>
              )}
            </div>
          </BoardColumn>
        ) : null}
      </Board>

      {/* Оценка сопровождения (улучшение У-4, решение Р-565): клиенту
          завершённой работы, пока оценки нет. Пятый блок карточки клиента:
          «Управления работой» у него нет (Р-183). */}
      {rating?.mayRate === true ? (
        // Свёрткой, а не открытой формой: на экране работы на виду одна
        // форма — отправка сообщения, и страница не прокручивается (Р-169).
        // После отказа свёртка раскрыта с набранным (Р-279).
        <Disclosure title="Оцените сопровождение" id="rate" open={draft.score !== undefined} style={{ marginTop: 20 }}>
          <Text muted size={14} style={{ marginBottom: 14 }}>
            Работа завершена. Оценка и отзыв помогут нам сопровождать следующие работы лучше. Оценку
            можно поставить один раз.
          </Text>
          <Form action={rateWorkAction}>
            <input type="hidden" name="projectId" value={project.id} />
            <input type="hidden" name="code" value={project.code} />
            <Select label="Оценка" name="score" required defaultValue={draft.score ?? ''}>
              <option value="" disabled>
                — выберите —
              </option>
              <option value="5">5 — отлично</option>
              <option value="4">4 — хорошо</option>
              <option value="3">3 — удовлетворительно</option>
              <option value="2">2 — плохо</option>
              <option value="1">1 — очень плохо</option>
            </Select>
            <Field
              label="Отзыв"
              name="text"
              multiline
              defaultValue={draft.text}
              hint={`Необязательно, до ${RATING_TEXT_MAX} знаков: что получилось, что стоило сделать иначе.`}
            />
            <Checkbox name="publish" defaultChecked={draft.publish === 'on'} label="Разрешаю опубликовать отзыв на сайте без имени" />
            <FormActions>
              <Button>Отправить оценку</Button>
            </FormActions>
          </Form>
        </Disclosure>
      ) : null}

      {/* Ниже — то, что нужно не каждый раз: история и служебные действия.
          На виду они занимали пол-экрана, пересказывая этапы и переписку. */}
      <Disclosure title="История работы" tall style={{ marginTop: 20 }}>
          {events.length === 0 ? (
            <Text muted>Событий пока нет.</Text>
          ) : (
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 10 }}>
              {events.map((event) => (
                <li key={event.id}>
                  <Text size={14}>{event.line}</Text>
                  <Text muted size={13} style={{ marginTop: 2 }}>
                    {event.at}
                    {event.who === null ? '' : ` · ${event.who}`}
                  </Text>
                </li>
              ))}
            </ul>
          )}
      </Disclosure>

      {mayEdit || mayAssign || maySetManager || maySeeContacts ? (
        <Disclosure title="Управление работой" open={manageOpen} id="manage" style={{ marginTop: 10 }}>
            <div style={{ display: 'grid', gap: 20 }}>
              {mayEditStages ? (
                <>
                {/* Пустой план заводится по шаблону типа одним действием
                    (требование М-11, решение Р-303). */}
                {stages.length === 0 && templateSize > 0 ? (
                  <Form action={planFromTemplate} inline>
                    <input type="hidden" name="projectId" value={project.id} />
                    <input type="hidden" name="code" value={project.code} />
                    <Button tone="quiet">
                      {`Завести план по шаблону · ${templateSize} ${plural(templateSize, 'этап', 'этапа', 'этапов')}`}
                    </Button>
                  </Form>
                ) : null}
                <Form action={createStage}>
                  <input type="hidden" name="projectId" value={project.id} />
                  <input type="hidden" name="code" value={project.code} />
                  <Field
                    label="Новый этап"
                    name="title"
                    scope="new-stage"
                    required
                    placeholder="Глава 2. Модель отказов лимитирующих узлов"
                    hint="Название свободное; состояние выбирается на экране этапа из пяти."
                  />
                  <Field
                    label="Суть выполнения"
                    name="summary"
                    scope="new-stage"
                    multiline
                    placeholder="Что делается на этапе и чем он заканчивается"
                    hint="Видно клиенту в плане работ под раскрытием."
                  />
                  <Field label="Срок этапа" name="dueOn" scope="new-stage" type="date" />
                  <FormActions>
                    <Button tone="quiet">Добавить этап</Button>
                  </FormActions>
                </Form>
                </>
              ) : null}

              {/* Смена состояния — в два шага: выбор здесь, последствия,
                  причина для клиента и подтверждение — на отдельном экране
                  (требование М-09, решение Р-299). */}
              {mayEdit ? (
                <Form action={`/cabinet/projects/${project.code}/status`} method="get">
                  <Select
                    label="Состояние работы"
                    name="to"
                    required
                    defaultValue=""
                    hint={`Сейчас: ${PROJECT_STATUS_LABEL[project.status].toLowerCase()}. На следующем шаге — последствия, причина для клиента и подтверждение.`}
                  >
                    <option value="">— выберите действие —</option>
                    {nextProjectStatuses(project.status).map((status) => (
                      <option key={status} value={status}>
                        {PROJECT_STATUS_ACTION[status]}
                      </option>
                    ))}
                  </Select>
                  <FormActions>
                    <Button tone="quiet">Продолжить</Button>
                  </FormActions>
                </Form>
              ) : null}

              {mayEdit && closed ? (
                <Text muted size={14}>
                  {CLOSED_FOR_PRACTICE}. Этапы и куратор закрытой работы не меняются; карточку заказа,
                  сумму, состояние и клиента правят на «Редактировать заказ», поступления — на «Оплатах и документах».
                </Text>
              ) : null}

              {/* Карточка заказа — на своём экране «Редактировать заказ»:
                  одно место для карточки, вида, срока, суммы, состояния и
                  клиента (решение Р-872). Якорь прежней формы остаётся у
                  ссылки на него. */}
              {mayEdit ? <span id="manage-card" style={MANAGE_ANCHOR} /> : null}
              {mayEdit ? (
                <div>
                  <ButtonLink href={`/cabinet/projects/${encodeURIComponent(project.code)}/order`}>
                    Редактировать заказ
                  </ButtonLink>
                </div>
              ) : null}

              {mayAssign ? <span id="manage-expert" style={MANAGE_ANCHOR} /> : null}
              {mayAssign ? (
                <Form action={setExpert}>
                  <input type="hidden" name="projectId" value={project.id} />
                  <input type="hidden" name="code" value={project.code} />
                  <ActionError id={errorId} slot="expert" />
                  <Select
                    label="Куратор"
                    name="expertId"
                    defaultValue={draft.expertId ?? project.expertId ?? ''}
                    hint="Без договора поручения обработки персональных данных куратор не получит доступа к материалам клиента, даже будучи назначенным."
                  >
                    <option value="">— не назначен —</option>
                    {expertList.map((expert) => (
                      <option key={expert.id} value={expert.id}>
                        {expert.fullName}
                        {expert.expertProfile?.ndaSignedAt === null ||
                        expert.expertProfile?.ndaSignedAt === undefined
                          ? ' — без договора поручения'
                          : ''}
                      </option>
                    ))}
                  </Select>
                  {/* Назначен без договора поручения: работа молча вставала —
                      эксперт не видел материалов (требование М-16, Р-298). */}
                  {project.expert !== null && project.expert.expertProfile?.ndaSignedAt == null ? (
                    <Notice tone="quiet">
                      {`${project.expert.fullName} назначен без договора поручения: материалов клиента он не увидит, пока руководитель не отметит договор. ${
                        actor.role === 'MANAGER'
                          ? 'Руководителю отправлен вопрос.'
                          : 'Отметить договор можно в «Учётных записях».'
                      }`}
                    </Notice>
                  ) : null}
                  {/* Сданный куратором этап: при смене куратора пометка сдачи
                      гаснет (Э-05, Р-325) — предупреждение до сохранения
                      (улучшение УЭ-07, решение Р-384). */}
                  {project.expertId === null || !project.stages.some((stage) => stage.handedOverAt !== null) ? null : (
                    <Notice tone="quiet">
                      {`Сдано куратором и ждёт вашей проверки: ${project.stages
                        .filter((stage) => stage.handedOverAt !== null)
                        .map((stage) => `«${stage.title}»`)
                        .join(', ')}. При смене куратора пометка сдачи погаснет, и новый куратор начнёт с хода за собой.`}
                    </Notice>
                  )}
                  {/* Роль эксперта в работе — так его видит клиент вместо
                      ФИО (требование Т-11, О-10, решение Р-297). */}
                  <Select
                    label="Роль куратора в работе"
                    name="expertRole"
                    defaultValue={draft.expertRole ?? project.expertRole ?? 'SUBJECT_EXPERT'}
                    hint="Роль — для практики. Клиент видит «Куратор», степень и специальность — без имени и контактов."
                  >
                    {(Object.keys(EXPERT_ROLE_LABEL) as (keyof typeof EXPERT_ROLE_LABEL)[]).map((role) => (
                      <option key={role} value={role}>
                        {EXPERT_ROLE_LABEL[role]}
                      </option>
                    ))}
                  </Select>
                  <FormActions>
                    <Button tone="quiet">Сохранить куратора</Button>
                  </FormActions>
                </Form>
              ) : null}

              {maySetManager ? <span id="manage-manager" style={MANAGE_ANCHOR} /> : null}
              {maySetManager ? (
                <Form action={setManager}>
                  <input type="hidden" name="projectId" value={project.id} />
                  <input type="hidden" name="code" value={project.code} />
                  <ActionError id={errorId} slot="manager" />
                  <Select
                    label="Передать работу другому менеджеру"
                    name="managerId"
                    defaultValue={draft.managerId ?? project.managerId}
                    hint="Клиент увидит смену менеджера: меняется тот, кому он пишет."
                  >
                    {curatorList.map((curator) => (
                      <option key={curator.id} value={curator.id}>
                        {curator.fullName}
                        {curator.role === 'HEAD' ? ' — руководитель' : ''}
                      </option>
                    ))}
                  </Select>
                  {/* Причина — в истории для практики; клиенту — без неё
                      (требование РК-08, решение Р-344). */}
                  <Field
                    label="Причина передачи"
                    name="reason"
                    required
                    defaultValue={draft.reason ?? ''}
                    hint="Не длиннее 1000 знаков. Видна практике в истории работы и в письмах менеджерам; клиенту — только «Сменился менеджер работы»."
                  />
                  <FormActions>
                    <Button tone="quiet">Сохранить менеджера</Button>
                  </FormActions>
                </Form>
              ) : null}

              {maySeeContacts ? (
                <div>
                  <Mono>Клиент</Mono>
                  <Text size={14} style={{ marginTop: 8 }}>
                    {project.client.fullName}
                  </Text>
                  {project.client.email === null ? null : (
                    <Text muted size={13}>
                      {project.client.email}
                    </Text>
                  )}
                  {project.client.phone === null ? null : (
                    <Text muted size={13}>
                      {project.client.phone}
                    </Text>
                  )}
                  {/* Как человек просил с ним связываться. Куратор держится
                      этого списка, а не звонит наугад (решение Р-198). */}
                  {clientFullSupport ? (
                    <Text size={13} style={{ marginTop: 10 }}>
                      Просит полное сопровождение: менеджер ведёт работу сам и связывается первым.
                    </Text>
                  ) : null}
                  {clientContacts.length === 0 ? null : (
                    <ul
                      style={{
                        margin: '10px 0 0',
                        padding: 0,
                        listStyle: 'none',
                        display: 'grid',
                        gap: 6,
                      }}
                    >
                      {clientContacts.map((contact) => (
                        <li key={contact.id}>
                          <Text size={13}>
                            {contact.preferred ? 'Предпочитает: ' : ''}
                            {CONTACT_LABEL[contact.kind]}
                            {contact.value === null ? '' : ` — ${contact.value}`}
                          </Text>
                          {contact.note === null ? null : (
                            <Text muted size={13}>
                              {contact.note}
                            </Text>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {/* Вход клиенту открывает куратор работы: прежде это умел
                      только руководитель, и клиенты ручных заказов в кабинет
                      не попадали (решение Р-285). Почты в карточке нет —
                      её вписывают здесь же (решение Р-655). */}
                  {can(actor, 'CLIENT_ACCESS_OPEN', ref) ? (
                    <div style={{ marginTop: 14 }}>
                      <AccessLink
                        people={[
                          {
                            id: project.id,
                            label: `${project.client.fullName}${(project.client.email ?? '').trim() === '' ? '' : ` · ${project.client.email}`}`,
                          },
                        ]}
                        action={openAccessForClient}
                        field="projectId"
                        selectLabel="Открыть вход в кабинет"
                        submitLabel="Открыть клиенту вход"
                        askEmail={project.client.userId === null && (project.client.email ?? '').trim() === ''}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {can(actor, 'CONTRACT_VIEW', ref) && !forClient ? (
                <div>
                  <ButtonLink href={`/cabinet/projects/${project.code}/payments`}>
                    Оплаты и документы
                  </ButtonLink>
                </div>
              ) : null}
            </div>
        </Disclosure>
      ) : null}
    </Shell>
  );
}
