import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import ActionError from '../../../../../components/cabinet/ActionError';
import FormKey from '../../../../../components/cabinet/FormKey';
import DropFlag from '../../../../../components/cabinet/DropFlag';
import { OUTCOME_ANCHOR, OUTCOME_FLAGS, doneLine } from '../../../../../lib/cabinet/outcome-lines';
import Shell from '../../../../../components/cabinet/Shell';
import { MONO, SANS } from '../../../../../components/cabinet/tokens';
import {
  Button,
  Block,
  Outcome,
  Card,
  Checkbox,
  Chip,
  Disclosure,
  Field,
  FileField,
  Form,
  FormActions,
  FormRow,
  Heading,
  Mono,
  Notice,
  ScreenHead,
  Select,
  Text,
  TABLE_CELL,
  TABLE_NUM,
  formatDate,
  formatDay,
  formatSize,
} from '../../../../../components/cabinet/ui';
import { can } from '../../../../../lib/cabinet/access';
import { projectContract, projectMoney, projectPayouts, projectTypeExpenses } from '../../../../../lib/cabinet/finance';
import { economyOf, formatShare } from '../../../../../lib/cabinet/unit-economy';
import { MATERIAL_KIND_LABEL, type MaterialKind } from '../../../../../lib/cabinet/materials';
import {
  CLIENT_STATUS_LABEL,
  CLIENT_WAITS_INVOICE,
  formatAmount,
  isTrancheOverdue,
  nextTrancheStatuses,
  paidPercent,
  STATUS_LABEL,
  type TrancheStatus,
  writtenOffBeyond,
} from '../../../../../lib/cabinet/money';
import { moscowToday, now as clockNow } from '../../../../../lib/cabinet/clock';
import { projectByCode } from '../../../../../lib/cabinet/queries';
import { CHECK_TITLE, openChecks } from '../../../../../lib/cabinet/head-checks';
import { requireActor } from '../../../../../lib/cabinet/session';
import { flashEntry, formDraft } from '../../../../../lib/cabinet/flash';
import { RECEIPT_NOTE_MAX } from '../../../../../lib/cabinet/finance';
import { ReceiptForm } from '../../../../../components/cabinet/OrderMoney';
import {
  accruePayout,
  addContractTranche,
  closeHeadCheck,
  changeTrancheStatus,
  correctReceiptAction,
  dropTranche,
  payPayout,
  recordReceiptAction,
  saveProjectContract,
  uploadFinanceDocument,
} from '../../../actions';

export const metadata: Metadata = { title: 'Оплаты и документы' };

export const dynamic = 'force-dynamic';

/**
 * Тон чипа транша. Оплаченный выделен акцентом, остальные спокойны:
 * зелёный и красный дизайн-система держит за исходом действия, а статус
 * транша исходом не является (решение Р-146). Статус назван словом.
 */
/** Название перехода на кнопке; оплата идёт своей формой с датой. */
const TRANCHE_ACTION: Record<TrancheStatus, string> = {
  PLANNED: 'Отозвать счёт',
  INVOICED: 'Счёт выставлен',
  PAID: 'Отметить оплату',
  WRITTEN_OFF: 'Списать',
  REVERSED: 'Сторнировать',
};

const TONE: Record<TrancheStatus, 'accent' | 'neutral'> = {
  PAID: 'accent',
  INVOICED: 'neutral',
  PLANNED: 'neutral',
  WRITTEN_OFF: 'neutral',
  REVERSED: 'neutral',
};

export default async function PaymentsScreen({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ exceeds?: string; error?: string; received?: string; done?: string }>;
}) {
  const actor = await requireActor(`/cabinet/projects/${(await params).code}/payments`);

  const { code } = await params;
  const flags = await searchParams;
  const exceeds = flags.exceeds === '1';
  const project = await projectByCode(actor, decodeURIComponent(code));
  if (project === null) notFound();

  const ref = {
    id: project.id,
    clientId: project.clientId,
    managerId: project.managerId,
    expertId: project.expertId,
  };
  // Эксперт к договору не допущен: он видит только собственное вознаграждение.
  if (!can(actor, 'CONTRACT_VIEW', ref)) notFound();

  const mayEdit = can(actor, 'PAYMENT_EDIT', ref);
  const maySeeEconomy = can(actor, 'MARGIN_VIEW', ref);

  // Экран не ходит в базу сам: и договор, и начисления читаются службами,
  // которые сами спрашивают разрешение. Прежде условие доступа стояло
  // здесь, а выборка знала о нём только понаслышке (решение Р-185).
  const [money, contract, payouts, checks, typeSpend] = await Promise.all([
    projectMoney(actor, project.id),
    projectContract(actor, project.id),
    maySeeEconomy ? projectPayouts(actor, project.id) : Promise.resolve([]),
    // Дела руководителя по работе — акт и договор (РК-12, Р-338).
    openChecks(actor, project.id),
    // Доля расходов вида — только тому, кто видит экономику (К-4, Р-594).
    maySeeEconomy ? projectTypeExpenses(actor, project.id) : Promise.resolve(null),
  ]);

  // Просроченный платёж — тем же условием, что «Должники» и плитка
  // «Сводки» (требование РК-10, решение Р-345).
  const today = moscowToday(clockNow());
  // Списанное сверх остатка договора: видит только ведущий оплаты — у
  // остальных списанных траншей в выборке нет (Р-251, Р-700).
  const beyond = money === null || contract === null ? 0n : writtenOffBeyond(money.adjustment, contract.tranches);
  // Клиенту — его словами и доля от суммы к оплате, если она изменена по
  // договорённости; экран сотрудников и арифметика прежние (Р-315, решение
  // Р-746).
  const forClient = actor.role === 'CLIENT';
  // Доля оплаты — одна для всех ролей: от суммы к оплате, когда есть
  // корректировка. Прежде клиент читал «74 % суммы к оплате», а
  // руководитель по тому же договору — «66 % суммы договора»
  // (аудит 15.11.2026, Ф-14; решение Р-921; правило клиента — Р-746).
  const ofPayable = money !== null && money.adjustment > 0n;
  const progress = money === null ? 0 : paidPercent(money, true);
  // «Записать поступление» и исправление записи — тому, кто ведёт деньги
  // работы (Р-870, Р-871): отказ у своей формы, с набранным (Р-722).
  const failure = mayEdit ? await flashEntry(flags.error) : undefined;
  // Формы нового транша, документа и начисления свёрнуты: на виду —
  // состояние и главное действие строки, остальное за одним нажатием
  // (аудит 15.11.2026, В-2; решение Р-926; правило §12 `CABINET.md`). После
  // отказа без своей формы они раскрыты: причина стоит вверху экрана, и
  // форма, к которой она относится, не прячется.
  const formsOpen = flags.error !== undefined && failure?.slot === undefined;
  const draft = mayEdit ? ((await formDraft(flags.error)) ?? {}) : {};
  const received = mayEdit && flags.received === '1' && flags.error === undefined;
  // По обезличенному клиенту новые денежные записи не заводятся (Р-244):
  // форма, которая всегда отказывает, не показывается.
  const mayReceive = mayEdit && project.client.erasedAt === null;
  const overpaid = money !== null && money.received > money.contractTotal ? money.received - money.contractTotal : 0n;

  return (
    <Shell actor={actor} current="/cabinet/projects">
      <ScreenHead
        backHref={`/cabinet/projects/${project.code}`}
        backLabel={project.title}
        title="Оплаты и документы"
      />

      <ActionError id={flags.error} />
      {/* Короткое подтверждение исхода действия (Ф-12, решение Р-923). */}
      {doneLine(flags.done) === null ? null : <Outcome id={OUTCOME_ANCHOR}>{doneLine(flags.done)}</Outcome>}
      {flags.done === undefined ? null : <DropFlag names={OUTCOME_FLAGS} />}

      {/* Дела руководителя по работе: закрываются актом или отметкой
          (требование РК-12, решение Р-338). */}
      {checks.length === 0 ? null : (
        <Card style={{ marginBottom: 20 }}>
          <Heading level={2} size={3} style={{ marginBottom: 10 }}>
            Дела по работе
          </Heading>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 12 }}>
            {checks.map((check) => (
              <li key={check.id} style={{ display: 'grid', gap: 6 }}>
                <Text size={14}>
                  {check.kind === 'CONTRACT_BY_MANAGER' && check.project.contract !== null
                    ? `${CHECK_TITLE[check.kind]}: ${check.project.code}, ${formatAmount(check.project.contract.totalAmount)}`
                    : `${CHECK_TITLE[check.kind]}${check.stage === null ? '' : ` · «${check.stage.title}»`}`}
                </Text>
                <Text muted size={13}>
                  {check.kind === 'CONTRACT_BY_MANAGER'
                    ? `заведён ${formatDay(check.createdAt)}`
                    : `с ${formatDay(check.createdAt)}; закроется, когда будет приложен акт по работе`}
                </Text>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {(check.kind === 'CONTRACT_BY_MANAGER' ? ['проверено'] : check.kind === 'ACT_AFTER_REOPEN' ? ['проверено', 'не требуется'] : ['не требуется']).map((note) => (
                    <Form key={note} action={closeHeadCheck} inline>
                      <input type="hidden" name="checkId" value={check.id} />
                      <input type="hidden" name="code" value={project.code} />
                      <input type="hidden" name="note" value={note} />
                      <Button tone="quiet">{note === 'проверено' ? 'Проверено' : 'Не требуется'}</Button>
                    </Form>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {contract === null || money === null ? (
        <Card>
          <Text muted>Договор ещё не заведён.</Text>
        </Card>
      ) : (
        <>
          {/* Якорь `money` — кнопка «Деньги по заказу» с карточки работы
              ведёт сюда (Р-871). */}
          <Card id="money" style={{ marginBottom: 20, scrollMarginTop: 24 }}>
            {received ? (
              <Outcome>
                {overpaid > 0n
                  ? `Поступление записано. Поступило больше суммы договора на ${formatAmount(overpaid)}: если это доплата, увеличьте сумму договора в «Редактировать заказ».`
                  : 'Поступление записано.'}
              </Outcome>
            ) : null}
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <Chip mono>Договор № {contract.number}</Chip>
              {contract.signedOn === null ? null : (
                <Chip>от {formatDate(contract.signedOn)}</Chip>
              )}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: 20,
                marginTop: 20,
              }}
            >
              <div>
                <Mono>Сумма договора</Mono>
                <Text size={20} style={{ marginTop: 6, color: 'var(--pd-ink)' }}>
                  {formatAmount(money.contractTotal)}
                </Text>
              </div>
              {/* Корректировка сводит арифметику: «Сумма договора −
                  Корректировка − Получено = Осталось оплатить» (требования
                  Т-19, М-22, О-4, ОМ-30, решение Р-315). Одна арифметика для
                  всех ролей: ведущему оплаты она названа списанием по
                  траншам (улучшение УМ-07, решение Р-376); списанное сверх
                  остатка договора названо числом (решение Р-700). */}
              {money.adjustment === 0n ? null : (
                <div>
                  <Mono>{money.adjustment > 0n ? 'Корректировка суммы' : 'Оплачено сверх суммы договора'}</Mono>
                  <Text size={20} style={{ marginTop: 6, color: 'var(--pd-ink)' }}>
                    {/* Корректировка уменьшает сумму к оплате и стоит со знаком
                        «−», как в строке арифметики; оплаченное сверх договора
                        — без знака (решение Р-921). */}
                    {formatAmount(-money.adjustment)}
                  </Text>
                  {money.adjustment > 0n && !money.cancelled ? (
                    <Text muted size={13} style={{ marginTop: 4 }}>
                      {!mayEdit
                        ? 'сумма к оплате изменена по договорённости'
                        : beyond > 0n
                          ? `списано по траншам ниже в пределах остатка договора; ещё ${formatAmount(beyond)} сверх договора долгом не были`
                          : 'списано по траншам ниже'}
                    </Text>
                  ) : null}
                </div>
              )}
              <div>
                <Mono>Получено</Mono>
                <Text size={20} style={{ marginTop: 6, color: 'var(--pd-ink)' }}>
                  {formatAmount(money.received)}
                </Text>
              </div>
              <div>
                <Mono>Осталось оплатить</Mono>
                <Text size={20} style={{ marginTop: 6, color: 'var(--pd-ink)' }}>
                  {formatAmount(money.awaiting)}
                </Text>
                {/* У отменённой работы остаток не ждут: он учтён в потерях,
                    и ноль здесь — не «оплачено», а решение. Сотруднику это
                    названо прямо (решение Р-257). */}
                {money.cancelled ? (
                  <Text muted size={13} style={{ marginTop: 4 }}>
                    {/* Пометку отмены видит и клиент: ноль здесь — не
                        «оплачено», а отмена (требование Т-19, Р-315). */}
                    {money.cancelledOn === null ? 'Работа отменена' : `Работа отменена ${formatDate(money.cancelledOn)}`}
                    {mayEdit ? ' — остаток учтён в потерях' : ''}
                  </Text>
                ) : null}
              </div>
            </div>

            <div
              style={{
                height: 6,
                borderRadius: 6,
                background: 'var(--pd-divider)',
                overflow: 'hidden',
                marginTop: 20,
              }}
            >
              <div
                style={{
                  width: `${Math.min(progress, 100)}%`,
                  height: '100%',
                  background: 'var(--pd-accent)',
                }}
              />
            </div>
            <Text muted size={13} style={{ marginTop: 8 }}>
              Оплачено {progress}% {ofPayable ? 'суммы к оплате' : 'суммы договора'}
              {/* Остаток по договору, не разнесённый траншами, — подсказка
                  тому, кто ведёт оплаты: без транша у суммы нет срока и
                  счёта (решение Р-254). */}
              {mayEdit && !money.cancelled && money.awaiting > money.scheduled
                ? ` · не разнесено по траншам ${formatAmount(money.awaiting - money.scheduled)}`
                : ''}
            </Text>

            {/* Сколько денег пришло — одним действием: оплаченный транш
                «Поступление» с датой и внутренним комментарием (запрос
                владельца 13.11.2026, решение Р-871). */}
            {mayReceive ? (
              <div style={{ marginTop: 20, paddingTop: 20, borderTop: '1px solid var(--pd-divider)' }}>
                <ReceiptForm
                  action={recordReceiptAction}
                  code={project.code}
                  projectId={project.id}
                  errorId={flags.error}
                  draft={draft}
                  today={today.toISOString().slice(0, 10)}
                />
              </div>
            ) : null}
          </Card>

          {/* Экономика работы — только руководителю: поступило,
              вознаграждение куратора, маржа, расходы вида и маржа после
              них с долями (план по образцу К-4, решение Р-594). Маржа
              перенесена сюда из сводки выше: одна величина — одно место
              на экране (Р-194). Клиенту и менеджеру этих чисел не
              отдаёт служба, а не экран. */}
          {maySeeEconomy && money.margin !== undefined && typeSpend !== null ? (
            <EconomyBlock
              received={money.received}
              awaiting={money.awaiting}
              cancelled={money.cancelled}
              accrued={money.payoutsAccrued ?? 0n}
              paid={money.payoutsPaid ?? 0n}
              margin={money.margin}
              typeName={typeSpend.typeName}
              typeExpenses={typeSpend.share}
              pending={typeSpend.pending}
            />
          ) : null}

          {/* Якорь `tranches` — один для всех ролей, подпись по роли: к нему и
              к своему траншу ведут строки «Должников» (решение Р-747);
              после потоковой загрузки его доводит HashScroll (Р-697). */}
          <Block id="tranches" style={{ marginBottom: 20, scrollMarginTop: 24 }}>
            {/* Клиенту — «Платежи»: «транш» в его словаре не закреплён
                (Р-277, решение Р-746). */}
            <Heading level={2} size={3}>{forClient ? 'Платежи' : 'Транши'}</Heading>
            <Card style={{ marginTop: 12 }}>
              {contract.tranches.length === 0 ? (
                <Text muted>{forClient ? 'Платежей пока нет.' : 'Транши ещё не заведены.'}</Text>
              ) : (
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 16 }}>
                  {contract.tranches.map((tranche) => {
                    // Плановый день прошёл, а счёта нет: ход за практикой (Р-1082).
                    const waitsInvoice =
                      forClient &&
                      tranche.status === 'PLANNED' && tranche.documents.length === 0 && isTrancheOverdue(tranche, project.status, today);
                    return (
                    <li
                      key={tranche.id}
                      id={`tranche-${tranche.id}`}
                      style={{
                        // Отступ — чтобы у первой строки был виден и
                        // заголовок «Транши» над ней (решение Р-747).
                        scrollMarginTop: 88,
                        display: 'flex',
                        gap: 16,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        borderBottom: '1px solid var(--pd-divider)',
                        paddingBottom: 16,
                      }}
                    >
                      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                        <Text size={15} style={{ color: 'var(--pd-ink)' }}>
                          {tranche.title}
                          {tranche.stage === null ? '' : ` · этап ${tranche.stage.position}: ${tranche.stage.title}`}
                        </Text>
                        {forClient ? (
                          // Клиенту: у оплаченного без плановой даты — только
                          // дата оплаты; у просроченного без счёта — кто и что
                          // делает дальше и куда спросить (решение Р-746;
                          // «срок оплаты прошёл» — Р-345).
                          <Text muted size={13} style={{ marginTop: 2 }}>
                            {[
                              tranche.plannedDate === null
                                ? tranche.paidOn === null
                                  ? 'срок не задан'
                                  : null
                                : waitsInvoice
                                  ? `плановый срок был ${formatDate(tranche.plannedDate)}`
                                  : isTrancheOverdue(tranche, project.status, today)
                                  ? `срок оплаты прошёл ${formatDate(tranche.plannedDate)}`
                                  : `срок ${formatDate(tranche.plannedDate)}`,
                              // «Оплачен» говорит метка состояния справа: в строке
                              // — только дата, без повтора слова (В-8, Р-921).
                              tranche.paidOn === null ? null : `дата оплаты — ${formatDate(tranche.paidOn)}`,
                            ]
                              .filter((part) => part !== null)
                              .join(' · ')}
                            {waitsInvoice ? (
                              <>
                                {' · оплата — после счёта, его пришлёт менеджер · '}
                                <a className="cab-mark" href={`/cabinet/projects/${project.code}/messages#body`}>
                                  вопрос — в переписке
                                </a>
                              </>
                            ) : null}
                          </Text>
                        ) : (
                          <Text muted size={13} style={{ marginTop: 2 }}>
                            {tranche.plannedDate === null
                              ? 'срок не задан'
                              : !isTrancheOverdue(tranche, project.status, today)
                                ? `срок ${formatDate(tranche.plannedDate)}`
                                : `срок ${formatDate(tranche.plannedDate)} · просрочен`}
                            {tranche.paidOn === null
                              ? ''
                              : ` · дата оплаты — ${formatDate(tranche.paidOn)}`}
                          </Text>
                        )}
                      </div>
                      <Chip tone={TONE[tranche.status as TrancheStatus]}>
                        {waitsInvoice ? CLIENT_WAITS_INVOICE : (forClient ? CLIENT_STATUS_LABEL : STATUS_LABEL)[tranche.status as TrancheStatus]}
                      </Chip>
                      <Text size={16} style={{ color: 'var(--pd-ink)', fontVariantNumeric: 'tabular-nums' }}>
                        {formatAmount(tranche.amount)}
                      </Text>

                      {/* Кнопки строятся из той же таблицы переходов, что
                          проверяет сервер: прежде экран предлагал только
                          «Отметить оплату» — и у списанного транша тоже, — а
                          счёт и списание выставить было нечем (решение Р-224). */}
                      {mayEdit
                        ? nextTrancheStatuses(tranche.status as TrancheStatus).map((next) =>
                            next === 'PAID' ? (
                              <Form key={next} action={changeTrancheStatus} inline>
                                <input type="hidden" name="trancheId" value={tranche.id} />
                                <input type="hidden" name="code" value={project.code} />
                                <input type="hidden" name="status" value="PAID" />
                                <Field
                                  label={`Дата поступления: ${tranche.title}`}
                                  labelHidden
                                  name="paidOn"
                                  type="date"
                                  scope={tranche.id}
                                  required
                                  minWidth={170}
                                />
                                <Button tone="quiet">Отметить оплату</Button>
                              </Form>
                            ) : next === 'REVERSED' || next === 'WRITTEN_OFF' ? (
                              // Сторно — с причиной: ошибка отметки или
                              // возврат клиенту (решение Р-249); списание —
                              // тоже (улучшение УР-05, решение Р-388).
                              <Form key={next} action={changeTrancheStatus} inline>
                                <input type="hidden" name="trancheId" value={tranche.id} />
                                <input type="hidden" name="code" value={project.code} />
                                <input type="hidden" name="status" value={next} />
                                <Field
                                  label={`${next === 'REVERSED' ? 'Причина сторно' : 'Причина списания'}: ${tranche.title}`}
                                  labelHidden
                                  name="reason"
                                  scope={`${next === 'REVERSED' ? 'reverse' : 'writeoff'}-${tranche.id}`}
                                  required
                                  placeholder={next === 'REVERSED' ? 'Причина: ошибка отметки или возврат' : 'Причина списания'}
                                  minWidth={240}
                                />
                                {/* Необратимое действие — с отметкой, одной
                                    на все денежные действия (решение Р-909). */}
                                <Checkbox
                                  name="confirm"
                                  required
                                  nowrap
                                  label={next === 'REVERSED' ? 'Подтверждаю сторно' : 'Подтверждаю списание'}
                                />
                                <Button tone="quiet">{TRANCHE_ACTION[next]}</Button>
                              </Form>
                            ) : (
                              <Form key={next} action={changeTrancheStatus} inline>
                                <input type="hidden" name="trancheId" value={tranche.id} />
                                <input type="hidden" name="code" value={project.code} />
                                <input type="hidden" name="status" value={next} />
                                <Button tone="quiet">{TRANCHE_ACTION[next]}</Button>
                              </Form>
                            ),
                          )
                        : null}
                      {/* Ошибочную запись поступления исправляют здесь же:
                          сумма, дата, комментарий; прежние значения — в
                          журнале. Снять поступление целиком — сторно
                          (Р-249, решение Р-871). */}
                      {mayEdit && tranche.status === 'PAID' ? (
                        <div style={{ flexBasis: '100%' }}>
                          {'note' in tranche && typeof tranche.note === 'string' ? (
                            <Text muted size={13} style={{ marginBottom: 8 }}>
                              {`Комментарий практики: ${tranche.note}`}
                            </Text>
                          ) : null}
                          <Disclosure
                            title={`Исправить запись: ${formatAmount(tranche.amount)}${tranche.paidOn === null ? '' : ` от ${formatDate(tranche.paidOn)}`}`}
                            open={failure?.slot === `correct-${tranche.id}`}
                          >
                            <Form action={correctReceiptAction}>
                              <input type="hidden" name="trancheId" value={tranche.id} />
                              <input type="hidden" name="code" value={project.code} />
                              <ActionError id={flags.error} slot={`correct-${tranche.id}`} />
                              <FormRow>
                                <Field
                                  label="Сумма"
                                  name="amount"
                                  inputMode="decimal"
                                  scope={`correct-${tranche.id}`}
                                  required
                                  defaultValue={formatAmount(tranche.amount)}
                                />
                                <Field
                                  label="Дата поступления"
                                  name="paidOn"
                                  type="date"
                                  scope={`correct-${tranche.id}`}
                                  required
                                  defaultValue={tranche.paidOn?.toISOString().slice(0, 10) ?? ''}
                                />
                                <Field
                                  label="Комментарий"
                                  name="note"
                                  scope={`correct-${tranche.id}`}
                                  maxLength={RECEIPT_NOTE_MAX}
                                  defaultValue={'note' in tranche && typeof tranche.note === 'string' ? tranche.note : ''}
                                  hint="Виден только практике."
                                />
                              </FormRow>
                              <FormActions>
                                <Button tone="quiet">Сохранить исправление</Button>
                              </FormActions>
                            </Form>
                          </Disclosure>
                        </div>
                      ) : null}
                      {/* Плановый транш без документов удаляется: прежде
                          опечатку в сумме лечило только списание (Р-244). */}
                      {mayEdit && tranche.status === 'PLANNED' && tranche.documents.length === 0 ? (
                        <Form action={dropTranche} inline>
                          <input type="hidden" name="trancheId" value={tranche.id} />
                          <input type="hidden" name="code" value={project.code} />
                          <Checkbox name="confirm" required nowrap label="Подтверждаю удаление" />
                          <Button tone="quiet">Удалить транш</Button>
                        </Form>
                      ) : null}

                      <div style={{ flexBasis: '100%' }}>
                        {tranche.documents.length === 0 ? null : (
                          <ul
                            style={{
                              margin: '4px 0 0',
                              padding: 0,
                              listStyle: 'none',
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: 12,
                            }}
                          >
                            {tranche.documents.map((document) => (
                              <li key={document.id} style={{ fontFamily: SANS, fontSize: 14 }}>
                                {document.versions[0] === undefined ? (
                                  document.title
                                ) : (
                                  <a className="cab-mark" href={`/cabinet/files/${document.versions[0].id}`}>
                                    {MATERIAL_KIND_LABEL[document.kind as MaterialKind]}:{' '}
                                    {document.title}
                                  </a>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}

                        {mayEdit ? (
                          <Disclosure title={`Приложить документ к платежу: ${tranche.title}`} open={formsOpen} style={{ marginTop: 8 }}>
                            <Form
                              action={uploadFinanceDocument}
                              encType="multipart/form-data"
                              inline
                            >
                              <input type="hidden" name="projectId" value={project.id} />
                              <input type="hidden" name="code" value={project.code} />
                              <input type="hidden" name="trancheId" value={tranche.id} />
                              <Select
                                label={`Вид документа: ${tranche.title}`}
                                labelHidden
                                name="kind"
                                scope={tranche.id}
                                defaultValue="INVOICE"
                                minWidth={150}
                              >
                                <option value="INVOICE">счёт</option>
                                <option value="ACT">акт</option>
                              </Select>
                              <FileField
                                label={`Файл документа: ${tranche.title}`}
                                labelHidden
                                name="file"
                                scope={tranche.id}
                                required
                              />
                              <Button tone="quiet">Приложить</Button>
                            </Form>
                          </Disclosure>
                        ) : null}
                      </div>
                    </li>
                    );
                  })}
                </ul>
              )}

              {/* Превышение суммы договора не запрещается — бывает доплата по
                  дополнительному соглашению, — но и не принимается молча:
                  служба возвращала признак, а экран его терял (решение Р-224). */}
              {mayEdit && exceeds ? (
                <div style={{ marginTop: 16 }}>
                  <Notice tone="quiet">
                    Транш добавлен, но сумма траншей теперь больше суммы договора. Если это доплата
                    по дополнительному соглашению, поправьте сумму договора; если ошибка — уточните
                    транши.
                  </Notice>
                </div>
              ) : null}

              {/* Новый транш по отменённой работе служба не примет
                  (`ensureMoneyWritable`), и форма, которая всегда
                  отказывает, не показывается (решение Р-257). */}
              {mayEdit && !money.cancelled ? (
                <Disclosure title="Добавить транш" open={formsOpen} style={{ marginTop: 20 }}>
                  <Form
                    action={addContractTranche}
                  >
                    <input type="hidden" name="contractId" value={contract.id} />
                    <input type="hidden" name="code" value={project.code} />
                    <FormRow>
                      <Field
                        label="Назначение транша"
                        name="title"
                        scope="tranche"
                        required
                        placeholder="Старт работ"
                      />
                      <Field label="Сумма" name="amount" inputMode="decimal" scope="tranche" required placeholder="240 000" />
                      <Field label="Плановая дата" name="plannedDate" scope="tranche" type="date" />
                    </FormRow>
                    {/* Этап, за который транш: по нему подсказка «Следующий
                        этап не оплачен» (требование РК-12, решение Р-338). */}
                    {project.stages.length === 0 ? null : (
                      <Select label="Этап" name="stageId" scope="tranche" defaultValue="">
                        <option value="">По работе в целом</option>
                        {project.stages.map((stage) => (
                          <option key={stage.id} value={stage.id}>
                            {`Этап ${stage.position}: ${stage.title}`}
                          </option>
                        ))}
                      </Select>
                    )}
                    <FormActions>
                      <Button tone="quiet">Добавить транш</Button>
                    </FormActions>
                  </Form>
                </Disclosure>
              ) : null}
            </Card>
          </Block>

          <Block style={{ marginBottom: 20 }}>
            <Heading level={2} size={3}>Документы по договору</Heading>
            <Card style={{ marginTop: 12 }}>
              {contract.documents.length === 0 ? (
                <Text muted>
                  {/* Клиент документы не прикладывает: ему — что и где
                      появится (решение Р-746). */}
                  {forClient
                    ? 'Договор ещё не приложен. Счета и акты появятся у платежей выше.'
                    : 'Файл договора пока не приложен. Счета и акты прикладываются к траншам — так видно, какой платёж каким документом закрыт.'}
                </Text>
              ) : (
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 12 }}>
                  {contract.documents.map((document) => (
                    <li key={document.id}>
                      <Text size={15}>
                        {document.versions[0] === undefined ? (
                          document.title
                        ) : (
                          <a className="cab-mark" href={`/cabinet/files/${document.versions[0].id}`}>
                            {MATERIAL_KIND_LABEL[document.kind as MaterialKind]}: {document.title}
                          </a>
                        )}
                      </Text>
                      <Text muted size={13}>
                        {document.versions[0] === undefined
                          ? 'файл не приложен'
                          : `${formatSize(document.versions[0].sizeBytes)} · ${formatDay(document.versions[0].uploadedAt)}`}
                      </Text>
                    </li>
                  ))}
                </ul>
              )}

              {mayEdit ? (
                <Disclosure title="Приложить документ к договору" open={formsOpen} style={{ marginTop: 20 }}>
                  <Form
                    action={uploadFinanceDocument}
                    encType="multipart/form-data"
                  >
                    <input type="hidden" name="projectId" value={project.id} />
                    <input type="hidden" name="code" value={project.code} />
                    <input type="hidden" name="contractId" value={contract.id} />
                    <input type="hidden" name="kind" value="CONTRACT" />
                    <FormRow>
                      <Field
                        label="Название"
                        name="title"
                        maxLength={300}
                        scope="contract"
                        placeholder="Договор № Д-2026-001"
                      />
                      <FileField label="Файл" name="file" scope="contract" required />
                    </FormRow>
                    <FormActions>
                      <Button tone="quiet">Приложить договор</Button>
                    </FormActions>
                  </Form>
                </Disclosure>
              ) : null}
            </Card>
          </Block>

          {maySeeEconomy ? (
            // К блоку ведут строки «Вознаграждения кураторов»: отметка
            // выплаты — без прокрутки через формы траншей (решение Р-747).
            <Block id="payout" style={{ scrollMarginTop: 24 }}>
              <Heading level={2} size={3}>Вознаграждение куратора</Heading>
              <Card style={{ marginTop: 12 }}>
                {/* Маржа выше уже показана числом: текст не спорит с ней, а
                    говорит, почему начислений нет (решение Р-701). */}
                {payouts.length === 0 ? (
                  <Text muted>
                    {project.expertId !== null
                      ? 'Начислений нет: вознаграждение куратора ещё не начислено и в марже выше не учтено.'
                      : 'Начислений нет: куратор у работы не указан.'}
                  </Text>
                ) : (
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 14 }}>
                    {payouts.map((payout) => (
                      <li
                        key={payout.id}
                        style={{
                          display: 'flex',
                          gap: 16,
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          borderBottom: '1px solid var(--pd-divider)',
                          paddingBottom: 14,
                        }}
                      >
                        <div style={{ flex: '1 1 220px' }}>
                          <Text size={15} style={{ color: 'var(--pd-ink)' }}>
                            {payout.expert?.fullName ?? 'куратор не указан'}
                          </Text>
                          {payout.comment === null ? null : (
                            <Text muted size={13}>
                              {payout.comment}
                            </Text>
                          )}
                        </div>
                        <Chip>
                          {payout.status === 'PAID'
                            ? `выплачено ${formatDate(payout.paidOn)}`
                            : 'начислено'}
                        </Chip>
                        <Text size={16} style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {formatAmount(payout.amount)}
                        </Text>
                        {payout.status === 'PAID' ? null : (
                          <Form action={payPayout} inline>
                            <input type="hidden" name="payoutId" value={payout.id} />
                            <input type="hidden" name="code" value={project.code} />
                            <Field
                              label={`Дата выплаты: ${payout.expert?.fullName ?? 'начисление'}`}
                              labelHidden
                              name="paidOn"
                              type="date"
                              scope={payout.id}
                              required
                              minWidth={170}
                            />
                            <Checkbox name="confirm" required nowrap label="Подтверждаю выплату" />
                            <Button tone="quiet">Отметить выплату</Button>
                          </Form>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                <Disclosure title="Начислить вознаграждение" open={formsOpen} style={{ marginTop: 20 }}>
                  <Form
                    action={accruePayout}
                  >
                    <FormKey />
                    <input type="hidden" name="projectId" value={project.id} />
                    <input type="hidden" name="code" value={project.code} />
                    <FormRow>
                      <Field
                        label="Сумма начисления"
                        name="amount"
                        inputMode="decimal"
                        scope="payout"
                        required
                        placeholder="80 000"
                      />
                      <Field label="За что" name="comment" scope="payout" placeholder="Глава 2" />
                    </FormRow>
                    {/* Начисление по этапу — куратор видит его с названием
                        этапа (требование РК-11, решение Р-339). */}
                    {project.stages.length === 0 ? null : (
                      <Select label="Этап" name="stageId" scope="payout" defaultValue="">
                        <option value="">По работе в целом</option>
                        {project.stages.map((stage) => (
                          <option key={stage.id} value={stage.id}>
                            {`Этап ${stage.position}: ${stage.title}`}
                          </option>
                        ))}
                      </Select>
                    )}
                    <FormActions>
                      <Button tone="quiet">Начислить</Button>
                    </FormActions>
                  </Form>
                </Disclosure>
              </Card>
            </Block>
          ) : null}
        </>
      )}

      {/* Договор правится: номер, дата, сумма — не ниже полученного.
          Прежде форма была только для нового договора, а предупреждение
          о превышении советовало «поправить сумму договора» (Р-244). */}
      {mayEdit && contract !== null ? (
        <Disclosure title="Изменить договор" style={{ marginTop: 20 }}>
          <Form action={saveProjectContract}>
            <input type="hidden" name="projectId" value={project.id} />
            <input type="hidden" name="code" value={project.code} />
            <FormRow>
              <Field label="Номер" name="number" required defaultValue={contract.number} />
              <Field
                label="Дата подписания"
                name="signedOn"
                type="date"
                defaultValue={contract.signedOn?.toISOString().slice(0, 10) ?? ''}
              />
              <Field
                label="Сумма договора"
                name="totalAmount"
                inputMode="decimal"
                required
                defaultValue={formatAmount(contract.totalAmount)}
              />
            </FormRow>
            <FormActions>
              <Button tone="quiet">Сохранить договор</Button>
            </FormActions>
          </Form>
        </Disclosure>
      ) : null}

      {mayEdit && contract === null ? (
        <Card style={{ marginTop: 20 }}>
          <Heading level={3} style={{ marginBottom: 12 }}>
            Завести договор
          </Heading>
          <Form action={saveProjectContract}>
            <input type="hidden" name="projectId" value={project.id} />
            <input type="hidden" name="code" value={project.code} />
            <FormRow>
              <Field label="Номер" name="number" required placeholder="14-2026" />
              <Field label="Дата подписания" name="signedOn" type="date" />
              <Field label="Сумма договора" name="totalAmount" inputMode="decimal" required placeholder="600 000" />
            </FormRow>
            <FormActions>
              <Button>Сохранить</Button>
            </FormActions>
          </Form>
        </Card>
      ) : null}
    </Shell>
  );
}

/**
 * «Экономика работы» (К-4, Р-594): расчёт сверху вниз — что получено, что
 * ушло куратору, маржа, доля расходов вида и что осталось, у обеих маржей
 * доля в выручке работы. Правило разложения расходов вида — под таблицей.
 */
function EconomyBlock({
  received,
  awaiting,
  cancelled,
  accrued,
  paid,
  margin,
  typeName,
  typeExpenses,
  pending,
}: {
  received: bigint;
  awaiting: bigint;
  cancelled: boolean;
  accrued: bigint;
  paid: bigint;
  margin: bigint;
  typeName: string;
  typeExpenses: bigint;
  pending: bigint;
}) {
  const economy = economyOf({ received, awaiting, margin, typeExpenses });
  const rows: { label: string; note: string | null; amount: bigint; total?: boolean }[] = [
    // Те же имена, что в сводке договора выше: одна величина — одно имя
    // на экране (Р-257).
    { label: 'Получено', note: null, amount: received },
    {
      label: 'Осталось оплатить',
      note: cancelled ? 'работа отменена: остаток не ждут' : null,
      amount: awaiting,
    },
    {
      label: 'Вознаграждение куратора',
      note: accrued === 0n ? 'начислений нет' : `начислено; выплачено ${formatAmount(paid)}`,
      amount: -accrued,
    },
    {
      label: 'Маржа',
      note: `${formatShare(economy.marginShare)} от полученного и оставшегося к оплате`,
      amount: margin,
      total: true,
    },
    {
      label: `Расходы вида «${typeName}»`,
      note: 'доля работы по её поступлениям',
      amount: -typeExpenses,
    },
    {
      label: 'Маржа после расходов вида',
      note: `${formatShare(economy.netShare)} от полученного и оставшегося к оплате`,
      amount: economy.net,
      total: true,
    },
  ];
  return (
    <Block style={{ marginBottom: 20 }}>
      <Heading level={2} size={3}>Экономика работы</Heading>
      <Card style={{ marginTop: 12 }}>
        <table aria-label="Экономика работы" style={{ width: '100%', maxWidth: 720, borderCollapse: 'collapse', fontFamily: SANS }}>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th
                  scope="row"
                  style={{ ...TABLE_CELL, textAlign: 'left', fontWeight: row.total ? 600 : 400, color: 'var(--pd-ink)' }}
                >
                  {row.label}
                  {row.note === null ? null : (
                    <span style={{ display: 'block', fontSize: 13, fontWeight: 400, color: 'var(--pd-ink-muted)' }}>
                      {row.note}
                    </span>
                  )}
                </th>
                <td style={{ ...TABLE_NUM, fontWeight: row.total ? 600 : 400, color: 'var(--pd-ink)', whiteSpace: 'nowrap' }}>
                  {formatAmount(row.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Text muted size={13} style={{ marginTop: 14 }}>
          Расход вида за месяц делится между работами этого вида по их поступлениям в том же
          месяце; расход месяца без поступлений переходит на следующий месяц, где они есть.
          Общие расходы практики сюда не входят — они в{' '}
          <a href="/cabinet/manage/finance/profit">«Прибыли по месяцам»</a>.
          {pending > 0n ? ` По виду ещё не разложено ${formatAmount(pending)}: ляжет на следующие поступления.` : ''}
        </Text>
      </Card>
    </Block>
  );
}

