/**
 * REST API Яндекс Диска (решение Р-1097). Сети нет: переносчик запросов
 * подменён, проверяется разговор — что, куда и с каким заголовком уходит.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { diskFromEnv } from '../src/lib/disk/client.ts';
import { YandexDiskRest } from '../src/lib/disk/rest.ts';
import { accountRefused, DiskError, YandexDisk, type Transport } from '../src/lib/disk/webdav.ts';

const TOKEN = 'y0_secret';

interface Call { readonly method: string; readonly url: URL; readonly auth: string | null }

/** Поддельный Диск: папки и файлы в памяти; `refuse` подменяет ответ. */
function fakeDisk(refuse: (call: Call, n: number) => number | Error | null = () => null) {
  const calls: Call[] = [];
  const folders = new Set<string>();
  const files = new Map<string, Buffer>();
  const transport: Transport = async (raw, init) => {
    const url = new URL(raw);
    const call = { method: init.method!, url, auth: new Headers(init.headers).get('authorization') };
    calls.push(call);
    const refusal = refuse(call, calls.length);
    if (refusal instanceof Error) throw refusal;
    if (refusal !== null) return new Response('{}', { status: refusal });
    const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status });
    if (url.host === 'storage.test') {
      const key = url.searchParams.get('key')!;
      if (init.method === 'GET') return new Response(new Uint8Array(files.get(key)!), { status: 200 });
      files.set(key, Buffer.from(init.body as Uint8Array));
      return new Response(null, { status: 201 });
    }
    const where = url.searchParams.get('path')!;
    const href = `https://storage.test/?key=${encodeURIComponent(where)}`;
    if (url.pathname.endsWith('/upload')) return json(200, { href });
    if (url.pathname.endsWith('/download')) return files.has(where) ? json(200, { href }) : json(404, {});
    if (init.method === 'PUT') {
      if (folders.has(where)) return json(409, {});
      folders.add(where);
      return json(201, {});
    }
    return files.delete(where) ? new Response(null, { status: 204 }) : json(404, {});
  };
  const disk = new YandexDiskRest({ base: 'https://api.test', token: TOKEN, folder: 'ProDisser', transport, pauseMs: 0 });
  return { disk, calls, folders, files };
}

describe('REST API Диска (Р-1097)', () => {
  it('запись заводит папки от корня и кладёт файл; чтение возвращает те же байты', async () => {
    const { disk, folders, files } = fakeDisk();
    const name = 'Работы/PD-1/Глава 2/v1 — A&B + 100%.docx';
    await disk.put(name, Buffer.from('тело'));
    assert.deepEqual([...folders], [
      'disk:/ProDisser', 'disk:/ProDisser/Работы', 'disk:/ProDisser/Работы/PD-1', 'disk:/ProDisser/Работы/PD-1/Глава 2',
    ]);
    assert.deepEqual([...files.keys()], [`disk:/ProDisser/${name}`]);
    assert.equal((await disk.get(name))?.toString(), 'тело');
  });

  it('существующая папка (409) — не ошибка; перезапись разрешена явно', async () => {
    const { disk, calls, folders } = fakeDisk();
    folders.add('disk:/ProDisser');
    await disk.put('a.csv', Buffer.from('1'));
    await disk.put('a.csv', Buffer.from('2'));
    assert.equal((await disk.get('a.csv'))?.toString(), '2');
    const uploads = calls.filter((c) => c.url.pathname.endsWith('/upload'));
    assert.ok(uploads.every((c) => c.url.searchParams.get('overwrite') === 'true'));
  });

  it('токен уходит только в API, по временным ссылкам — нет', async () => {
    const { disk, calls } = fakeDisk();
    await disk.put('a.csv', Buffer.from('1'));
    await disk.get('a.csv');
    for (const c of calls) assert.equal(c.auth, c.url.host === 'api.test' ? `OAuth ${TOKEN}` : null);
    assert.ok(calls.some((c) => c.url.host === 'storage.test'));
  });

  it('обрыв передачи повторяется с новой ссылкой', async () => {
    let broken = false;
    const { disk, calls } = fakeDisk((c) => {
      if (c.url.host !== 'storage.test' || broken) return null;
      broken = true;
      return new Error('обрыв');
    });
    await disk.put('a.csv', Buffer.from('1'));
    assert.equal(calls.filter((c) => c.url.pathname.endsWith('/upload')).length, 2);
  });

  it('401 и 410 не повторяются и прерывают прогон; 429 повторяется; 507 — отказ файлу', async () => {
    for (const status of [401, 410]) {
      const { disk, calls } = fakeDisk(() => status);
      const error = await disk.put('a.csv', Buffer.from('1')).catch((e: unknown) => e);
      assert.ok(accountRefused(error), String(error));
      assert.doesNotMatch(String(error), new RegExp(TOKEN, 'u'));
      assert.equal(calls.length, 1);
    }
    const busy = fakeDisk((_, n) => (n === 1 ? 429 : null));
    await busy.disk.put('a.csv', Buffer.from('1'));
    assert.equal(busy.files.size, 1);
    const full = fakeDisk(() => 507);
    const error = await full.disk.put('a.csv', Buffer.from('1')).catch((e: unknown) => e);
    assert.ok(error instanceof DiskError && error.status === 507 && !accountRefused(error));
    assert.equal(full.calls.length, 1);
  });

  it('отсутствующий файл: чтение — null, удаление — не ошибка и не безвозвратно', async () => {
    const { disk, calls } = fakeDisk();
    assert.equal(await disk.get('.opis-zerkala.tsv'), null);
    await disk.remove('нет.docx');
    assert.equal(calls.at(-1)!.url.searchParams.get('permanently'), null);
  });
});

describe('выбор доступа к Диску (Р-1097)', () => {
  it('токен главнее пароля; без доступа — выключено', () => {
    const login = { YANDEX_DISK_USER: 'u', YANDEX_DISK_PASSWORD: 'p' };
    assert.ok(diskFromEnv({ ...login, YANDEX_DISK_TOKEN: TOKEN }) instanceof YandexDiskRest);
    assert.ok(diskFromEnv({ ...login, YANDEX_DISK_TOKEN: ' ' }) instanceof YandexDisk);
    assert.equal(diskFromEnv({ YANDEX_DISK_USER: 'u' }), null);
  });

  it('отчёт цепочки: адрес REST собран верно, токена в аргументах curl нет', () => {
    const script = readFileSync(path.join(import.meta.dirname, '..', '..', 'deploy', 'chain-check.sh'), 'utf8');
    const cut = (name: string) => {
      const at = script.indexOf(`\n${name}() {`);
      return script.slice(at, script.indexOf('\n}\n', at) + 3);
    };
    const run = (token: string) =>
      execFileSync('sh', ['-uc', [
        `read_env() { [ "$1" = YANDEX_DISK_TOKEN ] && echo "${token}"; return 0; }`,
        'BASE=https://webdav.test',
        'curl() { cat > /dev/null; printf "%s\\n" "$*" >&3; printf 200; }',
        cut('urlencode'), 'propfind() { echo "$1" >&3; printf 207; }', cut('disk_code'),
        'exec 3>&1; disk_code "ProDisser/Учёт/Книга.xlsx"',
      ].join('\n')], { encoding: 'utf8' });
    const rest = run(TOKEN);
    const url = new URL(/https:\S+/u.exec(rest)![0]);
    assert.equal(url.searchParams.get('path'), 'disk:/ProDisser/Учёт/Книга.xlsx');
    assert.doesNotMatch(rest, new RegExp(TOKEN, 'u'));
    assert.match(rest, /200$/u);
    const dav = run('');
    assert.equal(decodeURIComponent(dav.split('\n')[0]!), 'https://webdav.test/ProDisser/Учёт/Книга.xlsx');
    assert.match(dav, /200\s*$/u);
  });
});
