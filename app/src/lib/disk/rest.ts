import { foldersFor } from './paths.ts';
import { DiskError, refusalReason, type DiskClient, type Transport } from './webdav.ts';

/**
 * Клиент REST API Яндекс Диска (решение Р-1097).
 *
 * Зачем второй клиент: с осени 2026 года запись по WebDAV требует платного
 * тарифа Яндекс 360 (ответ 402, Р-1096), а REST API открыт приложению с
 * токеном OAuth и на бесплатной учётной записи. WebDAV остаётся: на Диске
 * организации он входит в тариф.
 *
 * Передача файла идёт в два шага: API выдаёт временную ссылку, а байты
 * уходят по ней — или приходят — без токена. Поэтому повтор начинается с
 * новой ссылки, а не с прежнего адреса.
 */
export interface RestOptions {
  readonly base: string;
  readonly token: string;
  readonly folder: string;
  readonly transport?: Transport;
  /** Сколько раз повторять при сетевом отказе, 429 или ответе 5xx. */
  readonly retries?: number;
  /** Шаг паузы между повторами; в проверках — ноль. */
  readonly pauseMs?: number;
}

/** Повторять есть смысл: сеть, частота запросов или сбой на стороне Яндекса. */
function transient(status: number): boolean {
  return status === 0 || status === 429 || (status >= 500 && status !== 507);
}

export class YandexDiskRest implements DiskClient {
  private readonly o: Required<RestOptions>;
  /** Папки, заведённые в этом прогоне: второй запрос по ним не нужен. */
  private readonly known = new Set<string>();

  constructor(options: RestOptions) {
    this.o = {
      ...options,
      base: options.base.replace(/\/+$/u, ''),
      retries: options.retries ?? 3,
      pauseMs: options.pauseMs ?? 2000,
      transport: options.transport ?? ((url, init) => fetch(url, init)),
    };
  }

  /** Адрес ресурса: путь на Диске — параметром, целиком закодированный. */
  private url(endpoint: string, relative: string, extra: Record<string, string> = {}): string {
    const parts = [this.o.folder, ...relative.split('/')].filter((part) => part.length > 0);
    const query = [['path', `disk:/${parts.join('/')}`], ...Object.entries(extra)]
      .map(([key, value]) => `${key}=${encodeURIComponent(value!)}`)
      .join('&');
    return `${this.o.base}/v1/disk/${endpoint}?${query}`;
  }

  private async send(
    what: string,
    url: string,
    init: RequestInit,
    allowed: readonly number[],
  ): Promise<Response> {
    let res: Response;
    try {
      res = await this.o.transport(url, { ...init, signal: AbortSignal.timeout(120_000) });
    } catch (e) {
      // Адрес временной ссылки в сообщение не попадает: он сам даёт доступ.
      throw new DiskError(`${what}: ${String(e).slice(0, 200)}`, 0);
    }
    if (allowed.includes(res.status)) return res;
    const reason = refusalReason(res.status);
    throw new DiskError(`${what}: ответ ${res.status}${reason === '' ? '' : ` — ${reason}`}`, res.status);
  }

  /** Запрос к API — единственное место, где передаётся токен. */
  private api(
    method: string,
    what: string,
    url: string,
    allowed: readonly number[],
  ): Promise<Response> {
    const headers = { authorization: `OAuth ${this.o.token}`, accept: 'application/json' };
    return this.send(what, url, { method, headers }, allowed);
  }

  private async link(what: string, url: string): Promise<string> {
    const res = await this.api('GET', what, url, [200]);
    const data = (await res.json()) as { href?: unknown };
    if (typeof data.href !== 'string' || !data.href.startsWith(this.o.base.startsWith('http://') ? 'http' : 'https://')) {
      throw new DiskError(`${what}: Диск не выдал ссылку`, 0);
    }
    return data.href;
  }

  private async retry<T>(action: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await action();
      } catch (e) {
        const again = !(e instanceof DiskError) || transient(e.status);
        if (!again || attempt >= this.o.retries) throw e;
        await new Promise((r) => setTimeout(r, attempt * this.o.pauseMs));
      }
    }
  }

  /** Папки заводятся от корня к файлу; существующая отвечает 409. */
  async ensureFolders(relative: string): Promise<void> {
    for (const folder of ['', ...foldersFor(relative)]) {
      if (this.known.has(folder)) continue;
      await this.retry(() =>
        this.api('PUT', `папка ${folder}`, this.url('resources', folder), [201, 409]),
      );
      this.known.add(folder);
    }
  }

  async put(relative: string, body: Buffer): Promise<void> {
    await this.ensureFolders(relative);
    await this.retry(async () => {
      const href = await this.link(
        `PUT ${relative}`,
        this.url('resources/upload', relative, { overwrite: 'true' }),
      );
      // 202 — файл принят, перенос на Диск завершается у Яндекса.
      await this.send(`PUT ${relative}`, href, { method: 'PUT', body: new Uint8Array(body) }, [201, 202]);
    });
  }

  /** Содержимое файла либо `null`, если его нет. */
  async get(relative: string): Promise<Buffer | null> {
    try {
      return await this.retry(async () => {
        const href = await this.link(`GET ${relative}`, this.url('resources/download', relative));
        const res = await this.send(`GET ${relative}`, href, { method: 'GET' }, [200]);
        return Buffer.from(await res.arrayBuffer());
      });
    } catch (e) {
      if (e instanceof DiskError && e.status === 404) return null;
      throw e;
    }
  }

  /**
   * Убрать файл в Корзину Диска — так же, как описано для зеркала в Р-252:
   * безвозвратное удаление здесь не включается.
   */
  async remove(relative: string): Promise<void> {
    await this.retry(() =>
      this.api('DELETE', `DELETE ${relative}`, this.url('resources', relative), [202, 204, 404]),
    );
  }
}
