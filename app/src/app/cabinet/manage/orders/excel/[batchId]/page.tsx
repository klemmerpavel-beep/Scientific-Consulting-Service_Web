import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

import ActionError from '../../../../../../components/cabinet/ActionError';
import Shell from '../../../../../../components/cabinet/Shell';
import {
  Button,
  ButtonLink,
  Card,
  Checkbox,
  Disclosure,
  Empty,
  Form,
  FormActions,
  Outcome,
  ScreenHead,
  Select,
  TABLE_CELL,
  TABLE_HEAD,
  TABLE_NUM,
  TABLE_NUM_HEAD,
  TableCard,
  Text,
  formatDate,
  plural,
} from '../../../../../../components/cabinet/ui';
import { SANS } from '../../../../../../components/cabinet/tokens';
import { can } from '../../../../../../lib/cabinet/access';
import { issueExplanation, statusDoubt } from '../../../../../../lib/cabinet/import/issue-note';
import { loadNewOrders, type NewOrderRow } from '../../../../../../lib/cabinet/import/new-orders';
import { formatAmount } from '../../../../../../lib/cabinet/money';
import { ORDERS_EXCEL_HREF, ORDERS_HREF, homeFor } from '../../../../../../lib/cabinet/nav';
import { OUTCOME_ANCHOR } from '../../../../../../lib/cabinet/outcome-lines';
import { curators, serviceTypes } from '../../../../../../lib/cabinet/queries';
import { requireActor } from '../../../../../../lib/cabinet/session';
import { createNewOrders } from '../../../../actions';

export const metadata: Metadata = { title: 'Новые заказы из Excel' };
export const dynamic = 'force-dynamic';

/** Перечень внутри свёртки — кеглем пояснений. */
const LIST = { margin: '8px 0 0', paddingLeft: 20, fontFamily: SANS, fontSize: 14, color: 'var(--pd-ink-secondary)' };

const orders = (count: number) => `${count} ${plural(count, 'заказ', 'заказа', 'заказов')}`;

/** На что посмотреть до заведения: сомнение словами, по строке на каждое. */
function remarks({ row, similar, repeated, hasLogin }: NewOrderRow): string[] {
  return [
    ...(similar.length === 0 ? [] : [`похоже, уже внесён: ${similar.join(', ')}`]),
    ...(repeated ? ['такая же строка есть выше'] : []),
    ...(hasLogin ? ['заказчик с таким ФИО уже входит в кабинет: заведите через «Новый заказ», там выбирается его карточка'] : []),
    ...(row.orderDate === null ? ['нет даты заказа'] : []),
    ...[statusDoubt(row)].filter((text) => text !== null),
    ...row.issues
      // Однофамильцы внутри таблицы заведению не мешают; тип выбирается
      // ниже; о состоянии говорит `statusDoubt`.
      .filter((issue) => !['DUPLICATE_CLIENT_BY_NAME', 'UNKNOWN_SUPPORT_TYPE', 'STATUS_FILL_CONFLICT'].includes(issue.code))
      .map((issue) => issueExplanation(issue, row) ?? issue.label),
  ];
}

export default async function NewOrdersScreen({
  params,
  searchParams,
}: {
  params: Promise<{ batchId: string }>;
  searchParams: Promise<{ error?: string; done?: string }>;
}) {
  const { batchId } = await params;
  const actor = await requireActor(`${ORDERS_EXCEL_HREF}/${batchId}`);
  if (!can(actor, 'IMPORT_RUN')) redirect(homeFor(actor));
  const [view, flags] = await Promise.all([loadNewOrders(actor, batchId), searchParams]);
  if (view === null) notFound();
  const { batch, fresh, held, differs, known } = view;

  if (batch.state === 'APPLIED') {
    const created = batch.rows.filter((row) => row.action === 'CREATE' && row.existingCode !== null);
    return (
      <Shell actor={actor} current={ORDERS_EXCEL_HREF}>
        <ScreenHead backHref={ORDERS_HREF} backLabel="Заказы" title="Новые заказы из Excel" />
        {flags.done === undefined ? null : (
          <Outcome id={OUTCOME_ANCHOR}>{`Заведено: ${orders(created.length)}. Писем клиентам не ушло.`}</Outcome>
        )}
        {created.length === 0 ? (
          <Empty title="Заказов не заведено">По этой загрузке новых работ нет.</Empty>
        ) : (
          <TableCard label="Заведённые заказы" style={{ marginBottom: 20 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
              <thead>
                <tr>
                  <th style={TABLE_HEAD} scope="col">Работа</th>
                  <th style={TABLE_HEAD} scope="col">Заказчик</th>
                  <th style={TABLE_HEAD} scope="col">Тип работы</th>
                  <th style={TABLE_NUM_HEAD} scope="col">Стоимость</th>
                </tr>
              </thead>
              <tbody>
                {created.map((row) => (
                  <tr key={row.rowNumber}>
                    <td style={TABLE_CELL}>
                      <a className="cab-mark" href={`/cabinet/projects/${encodeURIComponent(row.existingCode!)}`}>
                        {row.existingCode}
                      </a>
                    </td>
                    <td style={TABLE_CELL}>{row.customer}</td>
                    <td style={TABLE_CELL}>{row.rawType}</td>
                    <td style={TABLE_NUM}>{formatAmount(row.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
        )}
        <ButtonLink href={ORDERS_EXCEL_HREF}>Внести ещё</ButtonLink>
      </Shell>
    );
  }

  const [staff, types] = await Promise.all([curators(actor), serviceTypes(actor)]);
  const spellings = [...new Set(fresh.filter(({ row }) => row.typeCode === null).map(({ row }) => row.rawType))];

  return (
    <Shell actor={actor} current={ORDERS_EXCEL_HREF}>
      <ScreenHead
        backHref={ORDERS_EXCEL_HREF}
        backLabel="Внести из Excel"
        title="Новые заказы из Excel"
        note={`Прочитано строк: ${batch.rows.length}. Новых: ${fresh.length}${known === 0 ? '' : `, уже в кабинете: ${known}`}${held.length === 0 ? '' : `, требуют правки: ${held.length}`}. Снимите отметку с тех, что заводить не нужно.`}
      />
      <ActionError id={flags.error} />

      {held.length === 0 ? null : (
        <Disclosure title={`Не заводятся: ${held.length}`} open style={{ marginBottom: 16 }}>
          <Text muted size={14}>Поправьте эти строки в таблице и вставьте снова.</Text>
          <ul style={LIST}>
            {held.map(({ row, reason }) => (
              <li key={row.rowNumber}>{`строка ${row.rowNumber}, ${row.customer}: ${reason}`}</li>
            ))}
          </ul>
        </Disclosure>
      )}

      {differs.length === 0 ? null : (
        <Disclosure
          title={`Уже в кабинете, но с другими данными: ${differs.length}`}
          style={{ marginBottom: 16 }}
        >
          <Text muted size={14}>
            В таблице у этих работ другие стоимость, оплата, статус или срок. Здесь они не меняются: откройте работу и
            поправьте её в кабинете.
          </Text>
          <ul style={LIST}>
            {differs.map((row) => (
              <li key={row.rowNumber}>
                <a className="cab-mark" href={`/cabinet/projects/${encodeURIComponent(row.existingCode!)}`}>
                  {row.existingCode}
                </a>
                {` — ${row.customer}, ${row.rawType}`}
              </li>
            ))}
          </ul>
        </Disclosure>
      )}

      {fresh.length === 0 ? (
        <Empty title="Новых заказов нет">Все прочитанные строки уже в кабинете или требуют правки.</Empty>
      ) : (
        <Form action={createNewOrders}>
          <input type="hidden" name="batchId" value={batch.batchId} />
          <TableCard label="Новые заказы">
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 1000 }}>
              <thead>
                <tr>
                  <th style={TABLE_HEAD} scope="col">Заказчик</th>
                  <th style={TABLE_HEAD} scope="col">Дата</th>
                  <th style={TABLE_HEAD} scope="col">Тип и описание</th>
                  <th style={TABLE_HEAD} scope="col">Дедлайн</th>
                  <th style={TABLE_NUM_HEAD} scope="col">Стоимость</th>
                  <th style={TABLE_NUM_HEAD} scope="col">Оплачено</th>
                  <th style={TABLE_HEAD} scope="col">Статус</th>
                </tr>
              </thead>
              <tbody>
                {fresh.map((item) => {
                  const { row } = item;
                  const notes = remarks(item);
                  return (
                    <tr key={row.rowNumber}>
                      <td style={TABLE_CELL}>
                        <Checkbox
                          label={row.customer}
                          name="row"
                          value={String(row.rowNumber)}
                          // Возможный повтор отмечает сам руководитель.
                          defaultChecked={item.similar.length === 0 && !item.repeated && !item.hasLogin}
                        />
                      </td>
                      <td style={{ ...TABLE_CELL, whiteSpace: 'nowrap' }}>{formatDate(row.orderDate) ?? '—'}</td>
                      <td style={TABLE_CELL}>
                        {[row.rawType, row.topic].filter((part) => part !== '').join(' · ') || '—'}
                        {notes.length === 0 ? null : (
                          <div style={{ marginTop: 4, fontSize: 13, color: 'var(--pd-err-ink)' }}>{notes.join('; ')}</div>
                        )}
                      </td>
                      <td style={{ ...TABLE_CELL, whiteSpace: 'nowrap' }}>{formatDate(row.deadline) ?? '—'}</td>
                      <td style={TABLE_NUM}>{formatAmount(row.cost)}</td>
                      <td style={TABLE_NUM}>{formatAmount(row.paid)}</td>
                      <td style={{ ...TABLE_CELL, whiteSpace: 'nowrap' }}>{row.statusLabel}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableCard>
          <Card>
            <div style={{ display: 'grid', gap: 18, maxWidth: 520 }}>
              {spellings.map((spelling, index) => (
                <div key={spelling}>
                  <input type="hidden" name="spelling" value={spelling} />
                  <Select
                    label={spelling === '' ? 'Тип для строк без типа работы' : `Тип для «${spelling}»`}
                    name={`type-${index}`}
                    required
                    defaultValue=""
                    hint="Кабинет не узнал этот тип: выберите подходящий из справочника."
                  >
                    <option value="" disabled>
                      — выберите —
                    </option>
                    {types.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name}
                      </option>
                    ))}
                  </Select>
                </div>
              ))}
              <Select label="Менеджер работ" name="managerId" defaultValue={actor.id}>
                {staff.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.fullName}
                    {person.role === 'HEAD' ? ' — руководитель' : ''}
                  </option>
                ))}
              </Select>
              <FormActions>
                <Button>Завести отмеченные заказы</Button>
              </FormActions>
            </div>
          </Card>
        </Form>
      )}
    </Shell>
  );
}
