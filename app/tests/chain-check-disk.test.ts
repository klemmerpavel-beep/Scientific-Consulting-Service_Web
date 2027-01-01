/**
 * Причина остановки выгрузки на Диск в отчёте цепочки (решение Р-1096).
 *
 * Функция вырезается из скрипта и выполняется в sh на подставленном
 * журнале — как остальные звенья отчёта (Р-431, Р-986).
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

const script = readFileSync(path.join(import.meta.dirname, '..', '..', 'deploy', 'chain-check.sh'), 'utf8');
const start = script.indexOf('DISK_LOG=${CHAIN_DISK_LOG');
const block = script.slice(start, script.indexOf('\n}\n', start) + 3);
const dir = mkdtempSync(path.join(tmpdir(), 'pd-chain-disk-'));

function why(log: string | null): string {
  const file = path.join(dir, `log-${Math.random().toString(36).slice(2)}`);
  if (log !== null) writeFileSync(file, log);
  return execFileSync('sh', ['-uc', `${block}\ndisk_why`], {
    encoding: 'utf8',
    env: { ...process.env, CHAIN_DISK_LOG: file },
  }).trim();
}

const END = '2026-10-22T15:00:09+03:00 ОШИБКА: зеркало не обновилось\n';
const refused = (code: number) =>
  `2026-10-22T12:00:05.000Z ОШИБКА: не ушло «Работы/PD-2026-001/Иванов/v1 — глава.docx»: DiskError: PUT Работы/PD-2026-001/Иванов/v1 — глава.docx: ответ ${code}\n` +
  `DiskError: PUT .opis-zerkala.tsv: ответ ${code}\n    at YandexDisk.call (webdav.ts:88:15) {\n  status: ${code}\n}\n${END}`;

describe('причина остановки выгрузки в отчёте цепочки (Р-1096)', () => {
  it('журнал прежней редакции: код назван, имён файлов и клиентов нет', () => {
    const out = why(refused(402));
    assert.equal(out, 'Диск ответил 402: доступ по WebDAV требует платного тарифа Яндекс 360');
    assert.match(why(refused(507)), /нет места/u);
    assert.equal(why(refused(423)), 'Диск ответил 423');
  });

  it('журнал новой редакции читается так же', () => {
    const line =
      '2027-01-02T12:00:05.000Z ОШИБКА: выгрузка прервана: DiskError: MKCOL : ответ 402 — доступ по WebDAV требует платного тарифа Яндекс 360\n';
    assert.match(why(line + END), /^Диск ответил 402/u);
  });

  it('берётся последний прогон, а не код из прежнего', () => {
    assert.equal(why(`${refused(402)}TypeError: fetch failed\n${END}`), 'Диск не отвечает: сеть или тайм-аут');
    assert.equal(why(`${refused(402)}PrismaClientKnownRequestError\n${END}`), 'выгрузка не прочитала базу');
    assert.equal(why(`${refused(402)}RangeError: x\n${END}`), 'прогон падает до обращения к Диску');
  });

  it('занятый замок, пустой и отсутствующий журнал', () => {
    assert.match(why('2026-10-22T15:00:00+03:00 прошлый прогон ещё идёт — пропускаем этот час\n'), /держит замок/u);
    assert.equal(why(''), 'отказов в журнале нет');
    assert.equal(why(null), 'журнал выгрузки не читается');
  });
});
