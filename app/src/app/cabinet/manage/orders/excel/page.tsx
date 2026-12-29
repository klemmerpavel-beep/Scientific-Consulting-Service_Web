import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import ActionError from '../../../../../components/cabinet/ActionError';
import Shell from '../../../../../components/cabinet/Shell';
import {
  Button,
  Card,
  Disclosure,
  Field,
  FileField,
  Form,
  FormActions,
  Heading,
  ScreenHead,
  Text,
} from '../../../../../components/cabinet/ui';
import { can } from '../../../../../lib/cabinet/access';
import { PASTE_COLUMNS } from '../../../../../lib/cabinet/import/paste';
import { ORDERS_EXCEL_HREF, ORDERS_HREF, homeFor, menuLabel } from '../../../../../lib/cabinet/nav';
import { requireActor } from '../../../../../lib/cabinet/session';
import { stageNewOrders } from '../../../actions';

export const metadata: Metadata = { title: 'Внести из Excel' };
export const dynamic = 'force-dynamic';

/**
 * Новые заказы из таблицы руководителя (решение Р-1088): скопировал строки
 * в Excel — вставил сюда. Набирать их в форму второй раз не нужно.
 */
export default async function OrdersExcelScreen({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const actor = await requireActor(ORDERS_EXCEL_HREF);
  // Право то же, что у переноса книги: таблица несёт деньги всей практики.
  if (!can(actor, 'IMPORT_RUN')) redirect(homeFor(actor));
  const { error } = await searchParams;

  return (
    <Shell actor={actor} current={ORDERS_EXCEL_HREF}>
      <ScreenHead
        backHref={ORDERS_HREF}
        backLabel={menuLabel(actor, ORDERS_HREF) ?? 'Заказы'}
        title="Внести из Excel"
        note="Для новых заказов, которые уже записаны в вашей таблице. Сначала кабинет покажет, что прочитал; заказы появятся только после вашего подтверждения. Уже внесённые работы не меняются."
      />
      <ActionError id={error} />
      <Card style={{ marginBottom: 16 }}>
        <Heading level={2} style={{ marginBottom: 8 }}>
          Вставить строки
        </Heading>
        <Text muted style={{ marginBottom: 16 }}>
          Выделите в Excel строки новых заказов, скопируйте (Ctrl+C) и вставьте в поле (Ctrl+V).
        </Text>
        <Form action={stageNewOrders}>
          <Field
            label="Строки из Excel"
            name="rows"
            multiline
            required
            autoComplete="off"
            hint={`Порядок столбцов — ${PASTE_COLUMNS.join(' · ')} Если он другой, скопируйте строки вместе с шапкой. Цвет строк не вставляется: состояние берётся из текста статуса.`}
          />
          <FormActions>
            <Button>Показать заказы</Button>
          </FormActions>
        </Form>
      </Card>
      <Disclosure title="Выбрать файл целиком">
        <Form action={stageNewOrders}>
          <FileField
            label="Файл .xlsx"
            name="book"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            required
            hint="Кабинет сам отберёт строки, которых в нём ещё нет."
          />
          <FormActions>
            <Button tone="quiet">Найти новые заказы</Button>
          </FormActions>
        </Form>
      </Disclosure>
    </Shell>
  );
}
