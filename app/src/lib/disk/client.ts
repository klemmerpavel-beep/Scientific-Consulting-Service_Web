import { YandexDiskRest } from './rest.ts';
import { YandexDisk, type DiskClient } from './webdav.ts';

/**
 * Доступ к Диску из окружения (решение Р-1097). Задан `YANDEX_DISK_TOKEN` —
 * работа идёт по REST API; нет — по WebDAV с паролем приложения, как прежде.
 * Токен главнее: прежние логин и пароль можно не стирать.
 */
export const DISK_WEBDAV = 'https://webdav.yandex.ru';
export const DISK_API = 'https://cloud-api.yandex.net';

type Env = Readonly<Record<string, string | undefined>>;

/** Клиент Диска либо `null`, если доступ не задан: выгрузка выключена. */
export function diskFromEnv(env: Env): DiskClient | null {
  const value = (name: string): string => env[name]?.trim() ?? '';
  const folder = value('YANDEX_DISK_FOLDER') || 'ProDisser';
  const token = value('YANDEX_DISK_TOKEN');
  if (token !== '') {
    return new YandexDiskRest({ base: value('YANDEX_DISK_API') || DISK_API, token, folder });
  }
  const user = value('YANDEX_DISK_USER');
  const password = value('YANDEX_DISK_PASSWORD');
  if (user === '' || password === '') return null;
  return new YandexDisk({ base: value('YANDEX_DISK_WEBDAV') || DISK_WEBDAV, user, password, folder });
}
