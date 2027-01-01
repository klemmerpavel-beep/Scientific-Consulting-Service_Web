/**
 * Проверка оформления файла .docx в браузере (решение Р-1101).
 *
 * Модуль работает без сети и без зависимостей: читает ZIP через
 * `DecompressionStream`, разбирает WordprocessingML собственным разборщиком и
 * сверяет параметры с двумя стандартами. Файл не отправляется никуда: в
 * модуле нет ни сетевых вызовов, ни хранилищ, это охраняет
 * `tests/docx-check-r1101.test.ts`.
 *
 * Разборщик XML свой, а не `DOMParser`: тот же код выполняется в тестах на
 * настоящих файлах, где `DOMParser` нет.
 *
 * Проверяется только то, что записано в файле однозначно. Число страниц,
 * переносы и содержание из .docx без вёрстки не определить, поэтому таких
 * пунктов в отчёте нет; сомнительное помечается «проверьте вручную».
 */

// ------------------------------------------------------------------ стандарты

export type StandardId = 'vkr' | 'diss';

export const STANDARDS: Record<StandardId, { code: string; label: string }> = {
  vkr: { code: 'ГОСТ 7.32-2017', label: 'ВКР и диплом' },
  diss: { code: 'ГОСТ Р 7.0.11-2011', label: 'Диссертация' },
};

/** Поля страницы, мм: п. 6.1 ГОСТ 7.32-2017 и п. 5.3.7 ГОСТ Р 7.0.11-2011. */
const MARGINS: Record<StandardId, { left: number; right: number; top: number; bottom: number }> = {
  vkr: { left: 30, right: 15, top: 20, bottom: 20 },
  diss: { left: 25, right: 10, top: 20, bottom: 20 },
};

// -------------------------------------------------------------------- отчёт

/** fail — расходится со стандартом; note — проверьте вручную; ok — совпадает. */
export type CheckStatus = 'fail' | 'note' | 'ok';

export type Check = {
  id: string;
  title: string;
  status: CheckStatus;
  /** Что в файле */
  found: string;
  /** Что требует стандарт */
  required: string;
  /** Пункт стандарта */
  clause: string;
  /** Начала абзацев, по которым место находится поиском в Word */
  examples: string[];
};

export type Report = { standard: StandardId; checks: Check[]; paragraphs: number };

export type DocxErrorCode = 'browser' | 'size' | 'old' | 'broken' | 'empty';

export class DocxError extends Error {
  readonly code: DocxErrorCode;
  constructor(code: DocxErrorCode) {
    super(code);
    this.code = code;
  }
}

export const MAX_FILE_BYTES = 60 * 1024 * 1024;
/** Предел распакованной части: защита вкладки от архива-«бомбы». */
const MAX_PART_BYTES = 120 * 1024 * 1024;

// ---------------------------------------------------------------------- ZIP

type Entry = { method: number; size: number; offset: number };

function readDirectory(bytes: Uint8Array): Map<string, Entry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new DocxError('broken');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const out = new Map<string, Entry>();
  const names = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new DocxError('broken');
    const nameLength = view.getUint16(at + 28, true);
    const name = names.decode(bytes.subarray(at + 46, at + 46 + nameLength)).replace(/\\/g, '/');
    out.set(name, {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      offset: view.getUint32(at + 42, true),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return out;
}

async function readPart(bytes: Uint8Array, entry: Entry): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(entry.offset, true) !== 0x04034b50) throw new DocxError('broken');
  const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
  const packed = bytes.subarray(start, start + entry.size);
  let data: Uint8Array = packed;
  if (entry.method === 8) {
    const chunks: Uint8Array[] = [];
    let total = 0;
    const source = new Blob([packed as Uint8Array<ArrayBuffer>]).stream();
    const reader = source.pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_PART_BYTES) {
        await reader.cancel();
        throw new DocxError('size');
      }
      chunks.push(value);
    }
    data = new Uint8Array(total);
    let pos = 0;
    for (const chunk of chunks) { data.set(chunk, pos); pos += chunk.length; }
  } else if (entry.method !== 0) throw new DocxError('broken');
  const utf16 = data[0] === 0xff && data[1] === 0xfe;
  return new TextDecoder(utf16 ? 'utf-16le' : 'utf-8').decode(data);
}

// ---------------------------------------------------------------------- XML

export type Node = { n: string; a: Record<string, string>; c: Node[]; t: string };

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(s: string): string {
  if (!s.includes('&')) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e: string) => {
    if (e[0] !== '#') return ENTITIES[e] ?? all;
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
}

/** Конец тега: «>» внутри значения атрибута тегом не считается. */
function tagEnd(xml: string, from: number): number {
  let quote = '';
  for (let i = from; i < xml.length; i++) {
    const ch = xml[i]!;
    if (quote) { if (ch === quote) quote = ''; }
    else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '>') return i;
  }
  throw new DocxError('broken');
}

export function parseXml(xml: string): Node {
  const root: Node = { n: '', a: {}, c: [], t: '' };
  const stack: Node[] = [root];
  let at = 0;
  for (;;) {
    const open = xml.indexOf('<', at);
    const top = stack[stack.length - 1]!;
    if (open < 0) break;
    if (open > at) top.t += decode(xml.slice(at, open));
    if (xml.startsWith('<!--', open)) {
      const close = xml.indexOf('-->', open);
      if (close < 0) throw new DocxError('broken');
      at = close + 3;
      continue;
    }
    if (xml.startsWith('<![CDATA[', open)) {
      const close = xml.indexOf(']]>', open);
      if (close < 0) throw new DocxError('broken');
      top.t += xml.slice(open + 9, close);
      at = close + 3;
      continue;
    }
    const close = tagEnd(xml, open + 1);
    at = close + 1;
    const lead = xml[open + 1];
    if (lead === '?' || lead === '!') continue;
    if (lead === '/') {
      if (stack.length < 2 || xml.slice(open + 2, close).trim() !== top.n) throw new DocxError('broken');
      stack.pop();
      continue;
    }
    const single = xml[close - 1] === '/';
    const body = xml.slice(open + 1, single ? close - 1 : close);
    const space = body.search(/\s/);
    const node: Node = { n: space < 0 ? body : body.slice(0, space), a: {}, c: [], t: '' };
    if (space >= 0) {
      for (const m of body.slice(space).matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        node.a[m[1]!] = decode(m[2] ?? m[3] ?? '');
      }
    }
    top.c.push(node);
    if (!single) stack.push(node);
  }
  if (stack.length !== 1) throw new DocxError('broken');
  return root;
}

const child = (node: Node | undefined, name: string): Node | undefined => node?.c.find((x) => x.n === name);
const val = (node: Node | undefined, name: string): string | undefined => child(node, name)?.a['w:val'];
const on = (node: Node | undefined, name: string): boolean => {
  const c = child(node, name);
  return !!c && !['0', 'false', 'off'].includes(c.a['w:val'] ?? '1');
};
function* deep(node: Node): Generator<Node> {
  for (const c of node.c) { yield c; yield* deep(c); }
}

/** Мера в двадцатых долях пункта; строгий OOXML пишет её с единицей. */
function twips(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const m = raw.match(/^(-?[\d.]+)(mm|cm|in|pt|pc|pi)?$/);
  if (!m) return undefined;
  const unit = { mm: 1440 / 25.4, cm: 1440 / 2.54, in: 1440, pt: 20, pc: 240, pi: 240 }[m[2] ?? ''] ?? 1;
  return Number(m[1]) * unit;
}
const mm = (tw: number) => (tw * 25.4) / 1440;

// ------------------------------------------------------------------- модель

type ParaProps = { jc?: string; line?: number; rule?: string; first?: number; outline?: number; numId?: string; ilvl?: number };
type RunProps = { font?: string; size?: number; color?: string; raised?: boolean; hidden?: boolean };
type Run = RunProps & { text: string };

export type Para = {
  text: string;
  /** Номер, который Word ставит сам: «Таблица 1» из многоуровневого списка */
  auto: string;
  runs: Run[];
  jc: string;
  line: number;
  rule: string;
  first: number;
  heading: boolean;
  caption: boolean;
  toc: boolean;
  list: boolean;
  inTable: boolean;
  inBox: boolean;
  drawing: boolean;
  /** Абзац начинается табуляцией или пробелами вместо отступа */
  padded: boolean;
};
type Block = Para | 'table' | 'tableEnd';

type PageField = 'none' | 'center' | 'side' | 'unclear';
type Section = {
  width: number; height: number; left: number; right: number; top: number; bottom: number;
  header: PageField; footer: PageField; firstPage: boolean;
  start?: number; fmt: string;
};

export type DocModel = { blocks: Block[]; sections: Section[] };

const isPara = (b: Block | undefined): b is Para => !!b && typeof b === 'object';

/** Читает .docx: архив, стили, нумерацию, разделы и абзацы. */
export async function parseDocx(buffer: ArrayBuffer): Promise<DocModel> {
  if (buffer.byteLength > MAX_FILE_BYTES) throw new DocxError('size');
  const bytes = new Uint8Array(buffer);
  // D0 CF 11 E0 — контейнер .doc и .docx с паролем.
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) throw new DocxError('old');
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new DocxError('broken');
  if (typeof DecompressionStream === 'undefined') throw new DocxError('browser');
  try {
    new DecompressionStream('deflate-raw');
  } catch {
    throw new DocxError('browser');
  }
  try {
    return await build(bytes);
  } catch (error) {
    if (error instanceof DocxError) throw error;
    throw new DocxError('broken');
  }
}

async function build(bytes: Uint8Array): Promise<DocModel> {
  const files = readDirectory(bytes);
  const part = async (name: string): Promise<Node | undefined> => {
    const entry = files.get(name);
    return entry ? parseXml(await readPart(bytes, entry)) : undefined;
  };
  const rels = async (name: string): Promise<Map<string, { type: string; path: string }>> => {
    const cut = name.lastIndexOf('/') + 1;
    const dir = name.slice(0, cut);
    const root = await part(`${dir}_rels/${name.slice(cut)}.rels`);
    const out = new Map<string, { type: string; path: string }>();
    for (const r of child(root, 'Relationships')?.c ?? []) {
      const target = r.a.Target ?? '';
      const path = target.startsWith('/')
        ? target.slice(1)
        : new URL(target, `http://x/${dir}`).pathname.slice(1);
      out.set(r.a.Id ?? '', { type: (r.a.Type ?? '').split('/').pop()!, path: r.a.TargetMode === 'External' ? '' : path });
    }
    return out;
  };

  const top = [...(await rels('')).values()].find((r) => r.type === 'officeDocument');
  const main = top?.path ?? 'word/document.xml';
  const body = child(child(await part(main), 'w:document'), 'w:body');
  if (!body) throw new DocxError('broken');
  const links = await rels(main);
  const byType = async (type: string) => {
    const found = [...links.values()].find((r) => r.type === type);
    return found ? part(found.path) : undefined;
  };

  // Гарнитуры темы
  const theme = await byType('theme');
  const themeFont: Record<string, string> = {};
  if (theme) {
    for (const node of deep(theme)) {
      if (node.n === 'a:majorFont' || node.n === 'a:minorFont') {
        themeFont[node.n === 'a:majorFont' ? 'major' : 'minor'] = child(node, 'a:latin')?.a.typeface ?? '';
      }
    }
  }

  const readPara = (pPr: Node | undefined): ParaProps => {
    const out: ParaProps = {};
    if (!pPr) return out;
    const jc = val(pPr, 'w:jc');
    if (jc) out.jc = jc;
    const spacing = child(pPr, 'w:spacing')?.a;
    if (spacing?.['w:line'] !== undefined) {
      out.line = twips(spacing['w:line']);
      out.rule = spacing['w:lineRule'] ?? 'auto';
    }
    const ind = child(pPr, 'w:ind')?.a;
    if (ind) {
      const hanging = twips(ind['w:hanging']);
      const first = twips(ind['w:firstLine']);
      if (hanging !== undefined) out.first = -hanging;
      else if (first !== undefined) out.first = first;
    }
    const outline = val(pPr, 'w:outlineLvl');
    if (outline !== undefined) out.outline = Number(outline);
    const num = child(pPr, 'w:numPr');
    if (num) {
      const id = val(num, 'w:numId');
      if (id !== undefined) out.numId = id;
      const level = val(num, 'w:ilvl');
      if (level !== undefined) out.ilvl = Number(level);
    }
    return out;
  };
  const readRun = (rPr: Node | undefined): RunProps => {
    const out: RunProps = {};
    if (!rPr) return out;
    const fonts = child(rPr, 'w:rFonts')?.a;
    if (fonts) {
      // Кириллицу Word набирает гарнитурой hAnsi; ссылка на тему сильнее имени.
      const ref = fonts['w:hAnsiTheme'] ?? (fonts['w:hAnsi'] ? undefined : fonts['w:asciiTheme']);
      const font = ref ? themeFont[ref.startsWith('major') ? 'major' : 'minor'] : fonts['w:hAnsi'] ?? fonts['w:ascii'];
      if (font) out.font = font;
    }
    const size = val(rPr, 'w:sz');
    if (size !== undefined) out.size = (twips(size) ?? 20) / (/[a-z]/.test(size) ? 20 : 2);
    const color = val(rPr, 'w:color');
    if (color) out.color = color.toLowerCase();
    const align = val(rPr, 'w:vertAlign');
    if (align) out.raised = align !== 'baseline';
    if (child(rPr, 'w:vanish')) out.hidden = on(rPr, 'w:vanish');
    return out;
  };

  // Стили
  type Style = { name: string; based?: string; p: ParaProps; r: RunProps };
  const styles = new Map<string, Style>();
  let base: { p: ParaProps; r: RunProps } = { p: {}, r: {} };
  let normal = '';
  const sheet = child(await byType('styles'), 'w:styles');
  for (const node of sheet?.c ?? []) {
    if (node.n === 'w:docDefaults') {
      base = {
        p: readPara(child(child(node, 'w:pPrDefault'), 'w:pPr')),
        r: readRun(child(child(node, 'w:rPrDefault'), 'w:rPr')),
      };
    } else if (node.n === 'w:style') {
      const id = node.a['w:styleId'] ?? '';
      styles.set(id, {
        name: (val(node, 'w:name') ?? '').toLowerCase(),
        based: val(node, 'w:basedOn'),
        p: readPara(child(node, 'w:pPr')),
        r: readRun(child(node, 'w:rPr')),
      });
      if (node.a['w:type'] === 'paragraph' && ['1', 'true', 'on'].includes(node.a['w:default'] ?? '')) normal = id;
    }
  }
  const resolved = new Map<string, { p: ParaProps; r: RunProps; names: string[] }>();
  const style = (id: string) => {
    const known = resolved.get(id);
    if (known) return known;
    const chain: Style[] = [];
    const seen = new Set<string>();
    for (let k: string | undefined = id; k && styles.has(k) && !seen.has(k); k = styles.get(k)!.based) {
      seen.add(k);
      chain.unshift(styles.get(k)!);
    }
    const out = {
      p: Object.assign({}, ...chain.map((s) => s.p)) as ParaProps,
      r: Object.assign({}, ...chain.map((s) => s.r)) as RunProps,
      names: chain.map((s) => s.name),
    };
    resolved.set(id, out);
    return out;
  };

  // Нумерация: нужна подписям, номер в которых ставит сам Word
  const levels = new Map<string, { text: string; start: number }[]>();
  const nums = new Map<string, { abstract: string; restart: boolean }>();
  const numbering = child(await byType('numbering'), 'w:numbering');
  for (const node of numbering?.c ?? []) {
    if (node.n === 'w:abstractNum') {
      const list: { text: string; start: number }[] = [];
      for (const level of node.c) {
        if (level.n === 'w:lvl') list[Number(level.a['w:ilvl'])] = { text: val(level, 'w:lvlText') ?? '', start: Number(val(level, 'w:start') ?? 1) };
      }
      levels.set(node.a['w:abstractNumId'] ?? '', list);
    } else if (node.n === 'w:num') {
      nums.set(node.a['w:numId'] ?? '', {
        abstract: val(node, 'w:abstractNumId') ?? '',
        restart: node.c.some((x) => x.n === 'w:lvlOverride' && !!child(x, 'w:startOverride')),
      });
    }
  }
  const counters = new Map<string, number[]>();
  const started = new Set<string>();
  const nextNumber = (numId: string, ilvl: number): string => {
    const num = nums.get(numId);
    const list = num && levels.get(num.abstract);
    if (!num || !list?.[ilvl]) return '';
    if (num.restart && !started.has(numId)) counters.delete(num.abstract);
    started.add(numId);
    const now = counters.get(num.abstract) ?? [];
    now[ilvl] = (now[ilvl] ?? list[ilvl].start - 1) + 1;
    now.length = ilvl + 1;
    counters.set(num.abstract, now);
    return list[ilvl].text.replace(/%(\d)/g, (_, d: string) => String(now[Number(d) - 1] ?? list[Number(d) - 1]?.start ?? 1));
  };

  // Колонтитулы: есть ли поле PAGE и где оно стоит
  const pageField = async (id: string | undefined): Promise<PageField> => {
    const path = id ? links.get(id)?.path : '';
    const root = path ? await part(path) : undefined;
    if (!root) return 'none';
    let result: PageField = 'none';
    const look = (node: Node, boxed: boolean) => {
      for (const c of node.c) {
        if (c.n === 'mc:Fallback') continue;
        if (c.n !== 'w:p') { look(c, boxed || c.n === 'w:txbxContent'); continue; }
        let code = '';
        let tabs = false;
        let centerTab = false;
        for (const x of deep(c)) {
          if (x.n === 'w:instrText') code += x.t;
          else if (x.n === 'w:fldSimple') code += ` ${x.a['w:instr'] ?? ''} `;
          else if (x.n === 'w:ptab') centerTab = x.a['w:alignment'] === 'center';
          else if (x.n === 'w:tab' && !x.a['w:val']) tabs = true;
        }
        if (/(^|[^A-Z])PAGE([^A-Z]|$)/i.test(code)) {
          const pPr = child(c, 'w:pPr');
          const jc = readPara(pPr).jc ?? style(val(pPr, 'w:pStyle') ?? normal).p.jc ?? base.p.jc;
          const frame = child(pPr, 'w:framePr')?.a['w:xAlign'];
          const nested = [...deep(c)].some((x) => x.n === 'w:txbxContent');
          const where: PageField = boxed || nested ? 'unclear'
            : frame ? (frame === 'center' ? 'center' : 'side')
            : jc === 'center' || centerTab ? 'center'
            : tabs ? 'unclear' : 'side';
          if (result === 'none' || where === 'center') result = where;
        }
      }
    };
    look(root, false);
    return result;
  };

  const sections: Section[] = [];
  let refs: Record<string, string> = {};
  const addSection = async (node: Node) => {
    refs = { ...refs };
    for (const c of node.c) {
      if (c.n === 'w:headerReference' || c.n === 'w:footerReference') {
        refs[`${c.n === 'w:headerReference' ? 'h' : 'f'}:${c.a['w:type'] ?? 'default'}`] = c.a['r:id'] ?? '';
      }
    }
    const size = child(node, 'w:pgSz')?.a ?? {};
    const margin = child(node, 'w:pgMar')?.a ?? {};
    const num = child(node, 'w:pgNumType')?.a ?? {};
    const m = (name: string) => mm(Math.abs(twips(margin[`w:${name}`]) ?? 0));
    const header = await pageField(refs['h:default']);
    const footer = await pageField(refs['f:default']);
    const first = on(node, 'w:titlePg')
      ? (await pageField(refs['h:first'])) !== 'none' || (await pageField(refs['f:first'])) !== 'none'
      : header !== 'none' || footer !== 'none';
    sections.push({
      width: mm(twips(size['w:w']) ?? 12240), height: mm(twips(size['w:h']) ?? 15840),
      left: m('left') + m('gutter'), right: m('right'), top: m('top'), bottom: m('bottom'),
      header, footer, firstPage: first,
      ...(num['w:start'] === undefined ? {} : { start: Number(num['w:start']) }),
      fmt: num['w:fmt'] ?? 'decimal',
    });
  };

  // Абзацы по порядку документа
  const blocks: Block[] = [];
  const fields: string[] = [];
  const pending: Node[] = [];
  type Ctx = { table: boolean; box: boolean; toc: boolean };

  const walk = (node: Node, ctx: Ctx) => {
    for (const c of node.c) {
      if (c.n === 'w:p') paragraph(c, ctx);
      else if (c.n === 'w:tbl') {
        blocks.push('table');
        walk(c, { ...ctx, table: true });
        blocks.push('tableEnd');
      } else if (c.n === 'w:sdt') {
        const gallery = [...deep(child(c, 'w:sdtPr') ?? c)].find((x) => x.n === 'w:docPartGallery')?.a['w:val'] ?? '';
        walk(child(c, 'w:sdtContent') ?? { n: '', a: {}, c: [], t: '' }, { ...ctx, toc: ctx.toc || /table of contents/i.test(gallery) });
      } else if (c.n === 'mc:AlternateContent') {
        const pick = child(c, 'mc:Choice') ?? child(c, 'mc:Fallback');
        if (pick) walk(pick, ctx);
      } else if (c.n === 'w:sectPr' && node === body) pending.push(c);
      else if (c.n !== 'w:del' && c.n !== 'w:moveFrom' && c.c.length) walk(c, ctx);
    }
  };

  const paragraph = (node: Node, ctx: Ctx) => {
    const pPr = child(node, 'w:pPr');
    const st = style(val(pPr, 'w:pStyle') ?? normal);
    const p: ParaProps = { ...base.p, ...st.p, ...readPara(pPr) };
    const runs: Run[] = [];
    const boxes: Node[] = [];
    let drawing = false;
    let toc = ctx.toc || st.names.some((n) => /^(toc|table of figures|оглавление)/.test(n)) || fields.some((f) => /^\s*TOC\b/i.test(f));

    const collectBoxes = (x: Node) => {
      for (const c of x.c) {
        if (c.n === 'w:txbxContent') boxes.push(c);
        else if (c.n !== 'mc:Fallback') collectBoxes(c);
      }
    };
    const inline = (parent: Node) => {
      for (const c of parent.c) {
        if (c.n === 'w:r') run(c);
        else if (c.n === 'w:pPr' || c.n === 'w:del' || c.n === 'w:moveFrom') continue;
        else if (c.n === 'mc:AlternateContent') {
          const pick = child(c, 'mc:Choice') ?? child(c, 'mc:Fallback');
          if (pick) inline(pick);
        } else if (c.n.startsWith('w:') && c.c.length) inline(c);
      }
    };
    const run = (r: Node) => {
      const rPr = child(r, 'w:rPr');
      const rStyle = val(rPr, 'w:rStyle');
      const props: RunProps = { ...base.r, ...st.r, ...(rStyle ? style(rStyle).r : {}), ...readRun(rPr) };
      let text = '';
      const content = (x: Node) => {
        for (const c of x.c) {
          if (c.n === 'w:t') text += c.t;
          else if (c.n === 'w:tab') text += '\t';
          else if (c.n === 'w:br' || c.n === 'w:cr') text += '\n';
          else if (c.n === 'w:noBreakHyphen') text += '-';
          else if (c.n === 'w:fldChar') {
            const type = c.a['w:fldCharType'];
            if (type === 'begin') fields.push('');
            else if (type === 'end') fields.pop();
          } else if (c.n === 'w:instrText') {
            if (fields.length) fields[fields.length - 1] += c.t;
            if (/^\s*TOC\b/i.test(fields[fields.length - 1] ?? '')) toc = true;
          } else if (c.n === 'w:drawing' || c.n === 'w:pict' || c.n === 'w:object') {
            // Формулы MathType — тоже объекты, но не рисунки.
            const equation = [...deep(c)].some((y) => y.n === 'o:OLEObject' && /equation|mathtype/i.test(y.a.ProgID ?? ''));
            if (!equation) drawing = true;
            collectBoxes(c);
          } else if (c.n === 'mc:AlternateContent') {
            const pick = child(c, 'mc:Choice') ?? child(c, 'mc:Fallback');
            if (pick) content(pick);
          }
        }
      };
      content(r);
      if (text && !props.hidden) runs.push({ ...props, text });
    };
    inline(node);

    const raw = runs.map((r) => r.text).join('');
    const text = raw.replace(/[\u00a0\u202f]/g, ' ').replace(/[\u2060\u00ad\u200b]/g, '').replace(/\s+/g, ' ').trim();
    const numbered = p.numId !== undefined && p.numId !== '0';
    blocks.push({
      text,
      auto: numbered && (text || drawing) ? nextNumber(p.numId!, p.ilvl ?? 0) : '',
      runs,
      jc: p.jc ?? 'left',
      line: p.line ?? 240,
      rule: p.rule ?? 'auto',
      first: p.first ?? 0,
      heading: !toc && ((p.outline ?? 9) < 9 || st.names.some((n) => /^(heading|заголовок) ?\d/.test(n))),
      caption: st.names.some((n) => n === 'caption' || n === 'название объекта'),
      toc,
      list: numbered,
      inTable: ctx.table,
      inBox: ctx.box,
      drawing,
      padded: /^(\t| {3,}|\u00a0{3,})/.test(raw),
    });
    for (const box of boxes) walk(box, { ...ctx, box: true });
    const sect = child(pPr, 'w:sectPr');
    if (sect) pending.push(sect);
  };

  walk(body, { table: false, box: false, toc: false });
  for (const node of pending) await addSection(node);
  if (!blocks.some((b) => isPara(b) && b.text)) throw new DocxError('empty');
  return { blocks, sections };
}

// ----------------------------------------------------------------- проверки

const num = (x: number, digits = 1) => String(Number(x.toFixed(digits))).replace('.', ',');
const near = (a: number, b: number, d: number) => Math.abs(a - b) <= d;
const short = (s: string) => (s.length > 70 ? `${s.slice(0, 70).replace(/[\s,;:.]+\S*$/, '').replace(/[,;:.]+$/, '')}…` : s);
const plural = (n: number, one: string, few: string, many: string) => {
  const d = n % 10;
  const h = n % 100;
  return d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
};
/** «в 1 абзаце», «в 3 абзацах» */
const inParas = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'абзаце' : 'абзацах'}`;

/** Признак, на который приходится больше всего знаков абзаца. */
function dominant<T extends string | number>(p: Para, pick: (r: Run) => T): T | undefined {
  const sums = new Map<T, number>();
  for (const r of p.runs) {
    const n = r.text.trim().length;
    if (n && !r.raised) sums.set(pick(r), (sums.get(pick(r)) ?? 0) + n);
  }
  return [...sums].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** «14 пт — 96 % текста, 11 пт — 4 %»: доли по знакам, до трёх значений. */
function shares(paras: Para[], label: (p: Para) => string): string {
  const sums = new Map<string, number>();
  let total = 0;
  for (const p of paras) {
    sums.set(label(p), (sums.get(label(p)) ?? 0) + p.text.length);
    total += p.text.length;
  }
  const rows = [...sums].sort((a, b) => b[1] - a[1]);
  if (rows.length === 1) return rows[0]![0];
  const list = rows.slice(0, 3).map(([k, n]) => {
    const part = Math.round((n / total) * 100);
    return `${k}: ${part < 1 ? 'менее 1' : part} %`;
  });
  return `${list.join(', ')}${rows.length > 3 ? ' и другие' : ''}`;
}

const examples = (paras: Para[]) => paras.slice(0, 3).map((p) => short(p.text));

const BODY_LENGTH = 80;
/** Основной текст: длинные абзацы вне таблиц, списков, заголовков, оглавления и подписей. */
function bodyParagraphs(model: DocModel, captions: Set<Para>): Para[] {
  return model.blocks.filter((b): b is Para => isPara(b) && !b.inTable && !b.inBox && !b.heading && !b.toc && !b.list
    && !b.caption && !captions.has(b) && b.jc !== 'center' && b.jc !== 'right' && b.jc !== 'end' && b.text.length >= BODY_LENGTH);
}

// Подписи таблиц и рисунков
const NUMBER = '(?:[А-ЯЁA-Z]\\.)?\\d+(?:\\.\\d+)*';
const TABLE_CAPTION = new RegExp(`^Таблица\\s*(?:№\\s*)?(${NUMBER})([\\s\\S]*)$`, 'iu');
const FIGURE_CAPTION = new RegExp(`^(?:Рисунок|Рис\\.?)\\s*(?:№\\s*)?(${NUMBER})([\\s\\S]*)$`, 'iu');

export type Caption = { para: Para; text: string; number: string; rest: string; place: 'before' | 'after' | 'unknown' };

function findCaptions(model: DocModel, kind: 'table' | 'figure'): Caption[] {
  const re = kind === 'table' ? TABLE_CAPTION : FIGURE_CAPTION;
  const { blocks } = model;
  const empty = (b: Block) => isPara(b) && !b.text && !b.drawing;
  const out: Caption[] = [];
  blocks.forEach((b, i) => {
    if (!isPara(b) || b.toc || b.heading) return;
    const text = `${b.auto} ${b.text}`.trim();
    const m = text.match(re);
    if (!m) return;
    let prev = i - 1;
    let next = i + 1;
    while (prev >= 0 && empty(blocks[prev]!)) prev--;
    while (next < blocks.length && empty(blocks[next]!)) next++;
    const object = (x: Block | undefined, side: 'table' | 'tableEnd') => (kind === 'table' ? x === side : isPara(x) && x.drawing);
    // Подпись стоит до объекта, если объект — следующий блок.
    const below = object(blocks[next], 'table');
    const above = object(blocks[prev], 'tableEnd') || (kind === 'figure' && b.drawing);
    const rest = m[2]!;
    if (!(below || above || b.caption || !rest.trim() || /^\s*[–—−-]\s*\S/u.test(rest))) return;
    const place = kind === 'table' ? (below ? 'before' : above ? 'after' : 'unknown') : (above ? 'after' : below ? 'before' : 'unknown');
    out.push({ para: b, text, number: m[1]!.toUpperCase(), rest, place });
  });
  return out;
}

/** Сбои нумерации: повторы, пропуски, смешение сквозной и по разделам. */
export function sequenceIssues(numbers: string[]): string[] {
  const issues: string[] = [];
  const plain = numbers.filter((n) => /^\d/.test(n));
  const depths = new Set(plain.map((n) => n.split('.').length));
  if (depths.size > 1) issues.push('смешаны сквозная нумерация и нумерация по разделам');
  const last = new Map<string, number>();
  const seen = new Set<string>();
  for (const n of numbers) {
    const cut = n.lastIndexOf('.');
    const group = n.slice(0, cut + 1);
    const k = Number(n.slice(cut + 1));
    if (seen.has(n)) { issues.push(`номер ${n} повторяется`); continue; }
    seen.add(n);
    const want = (last.get(group) ?? 0) + 1;
    if (k > want) issues.push(k - want === 1 ? `перед номером ${n} пропущен ${group}${want}` : `перед номером ${n} пропущены ${group}${want}–${group}${k - 1}`);
    else if (k < want) issues.push(`номер ${n} стоит после ${group}${want - 1}`);
    last.set(group, Math.max(k, last.get(group) ?? 0));
  }
  return issues;
}

/** Номера, упомянутые в тексте: «табл. 2», «рисунках 1–3», «таблицах 1.1 и 1.2». */
export function mentioned(text: string, kind: 'table' | 'figure'): Set<string> {
  const word = kind === 'table' ? 'табл(?:\\.|иц[а-яё]*)' : 'рис(?:\\.|ун[а-яё]*)';
  const re = new RegExp(`(?:^|[^а-яё])${word}\\s*(?:№\\s*)?(${NUMBER}(?:\\s*(?:,|;|и|или|–|—|-)\\s*${NUMBER})*)`, 'giu');
  const out = new Set<string>();
  for (const m of text.matchAll(re)) {
    let prev = '';
    let range = false;
    for (const t of m[1]!.matchAll(new RegExp(`(${NUMBER})|([–—-])`, 'giu'))) {
      if (t[2]) { range = true; continue; }
      const n = t[1]!.toUpperCase();
      if (range && prev) {
        const cut = n.lastIndexOf('.') + 1;
        const from = Number(prev.slice(prev.lastIndexOf('.') + 1));
        const to = Number(n.slice(cut));
        if (prev.slice(0, prev.lastIndexOf('.') + 1) === n.slice(0, cut) && to - from < 200) {
          for (let k = from + 1; k < to; k++) out.add(n.slice(0, cut) + k);
        }
      }
      out.add(n);
      prev = n;
      range = false;
    }
  }
  return out;
}

/** Строка идёт после «В файле:»: со строчной, кроме «А4» и названий гарнитур. */
const lower = (s: string) => (/^[А-ЯЁ](?:[а-яё]|\s)/u.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
/** Несколько сбоев одной строкой: первые четыре и счёт остальных. */
const listed = (issues: string[]) => {
  const extra = issues.length - 4;
  return issues.slice(0, 4).join('; ') + (extra > 0 ? ` и ещё ${extra}` : '');
};

/** Сверяет разобранный файл с выбранным стандартом. */
export function checkModel(model: DocModel, standard: StandardId): Report {
  const vkr = standard === 'vkr';
  const tables = findCaptions(model, 'table');
  const figures = findCaptions(model, 'figure');
  const body = bodyParagraphs(model, new Set([...tables, ...figures].map((c) => c.para)));
  const paras = model.blocks.filter(isPara);
  const { sections } = model;
  const checks: Check[] = [];
  const add = (id: string, title: string, clause: string, required: string, status: CheckStatus, found: string, ex: string[] = []) =>
    checks.push({ id, title, clause, required: lower(required), status, found: lower(found), examples: ex });

  // Формат листа
  {
    const a4 = (s: Section) => near(Math.min(s.width, s.height), 210, 1.5) && near(Math.max(s.width, s.height), 297, 1.5);
    const bad = sections.filter((s) => !a4(s));
    add('paper', 'Формат листа', vkr ? 'п. 6.1' : 'п. 5.3.6', 'А4, 210 × 297 мм', bad.length ? 'fail' : 'ok',
      bad.length ? `${num(bad[0]!.width, 0)} × ${num(bad[0]!.height, 0)} мм${sections.length > 1 ? `, разделов Word с другим форматом: ${bad.length} из ${sections.length}` : ''}` : 'А4');
  }

  // Поля; у альбомного листа поля поворачиваются вместе с ним
  {
    const want = MARGINS[standard];
    const fits = (s: Section, m: typeof want) => near(s.left, m.left, 0.6) && near(s.right, m.right, 0.6) && near(s.top, m.top, 0.6) && near(s.bottom, m.bottom, 0.6);
    const ok = (s: Section) => fits(s, want) || (s.width > s.height && (
      fits(s, { top: want.left, bottom: want.right, left: want.bottom, right: want.top })
      || fits(s, { top: want.right, bottom: want.left, left: want.top, right: want.bottom })));
    const bad = sections.map((s, i) => ({ s, i })).filter(({ s }) => !ok(s));
    const show = (s: Section) => `левое ${num(s.left)}, правое ${num(s.right)}, верхнее ${num(s.top)}, нижнее ${num(s.bottom)} мм`;
    const kinds = [...new Set(bad.map(({ s }) => show(s)))];
    add('margins', 'Поля страницы', vkr ? 'п. 6.1' : 'п. 5.3.7',
      `Левое ${want.left}, правое ${want.right}, верхнее ${want.top}, нижнее ${want.bottom} мм`, bad.length ? 'fail' : 'ok',
      bad.length
        ? `${kinds[0]!}${sections.length > 1 ? `; расходятся разделы Word: ${bad.length} из ${sections.length}` : ''}${kinds.length > 1 ? `, вариантов полей: ${kinds.length}` : ''}`
        : 'Совпадают');
  }

  if (body.length) {
    // Кегль
    {
      const size = (p: Para) => dominant(p, (r) => r.size ?? 10) ?? 10;
      const bad = body.filter((p) => size(p) < 12 || (!vkr && size(p) > 14));
      const mixed = new Set(body.map(size)).size > 1;
      add('size', 'Кегль основного текста', vkr ? 'п. 6.1' : 'п. 5.3.6', vkr ? 'Не менее 12 пт' : '12–14 пт',
        bad.length ? 'fail' : mixed ? 'note' : 'ok',
        `${shares(body, (p) => `${num(size(p))} пт`)}${bad.length ? `. Расходится в ${inParas(bad.length)}` : mixed ? '. Кегль допустимый, но неодинаковый' : ''}`,
        examples(bad.length ? bad : mixed ? minority(body, size) : []));
    }
    // Гарнитура: 7.32 рекомендует Times New Roman, 7.0.11 гарнитуру не задаёт
    {
      const font = (p: Para) => dominant(p, (r) => r.font ?? 'Times New Roman') ?? 'Times New Roman';
      const other = vkr ? body.filter((p) => font(p) !== 'Times New Roman') : minority(body, font);
      add('font', 'Гарнитура', vkr ? 'п. 6.1' : 'п. 5.3.6',
        vkr ? 'Рекомендован Times New Roman' : 'Стандарт гарнитуру не задаёт; проверяется, что она одна',
        other.length ? 'note' : 'ok', shares(body, font), examples(other));
    }
    if (vkr) {
      const color = (p: Para) => dominant(p, (r) => r.color ?? 'auto') ?? 'auto';
      const bad = body.filter((p) => !['auto', '000000', 'black'].includes(color(p)));
      add('color', 'Цвет текста', 'п. 6.1', 'Чёрный', bad.length ? 'fail' : 'ok',
        bad.length ? `Другой цвет в ${inParas(bad.length)}` : 'Чёрный', examples(bad));
    }
    // Интервал
    {
      const auto = body.filter((p) => p.rule === 'auto');
      const fixed = body.filter((p) => p.rule !== 'auto');
      const bad = auto.filter((p) => !near(p.line / 240, 1.5, 0.03));
      const label = (p: Para) => (p.rule === 'auto' ? num(p.line / 240, 2) : `${p.rule === 'exact' ? 'точно' : 'минимум'} ${num(p.line / 20)} пт`);
      add('spacing', 'Межстрочный интервал', vkr ? 'п. 6.1' : 'п. 5.3.6', 'Полуторный',
        bad.length ? 'fail' : fixed.length ? 'note' : 'ok',
        `${shares(body, label)}${bad.length ? `. Расходится в ${inParas(bad.length)}` : fixed.length ? '. Интервал в пунктах сравните с полуторным вручную' : ''}`,
        examples(bad.length ? bad : fixed));
    }
    // Абзацный отступ; продолжение после формулы («где …») начинается без отступа
    {
      const set = body.filter((p) => !/^[а-яёa-z]/u.test(p.text));
      const cm = (p: Para) => Math.round((mm(p.first) / 10) * 100) / 100;
      const counts = new Map<number, number>();
      for (const p of set) counts.set(cm(p), (counts.get(cm(p)) ?? 0) + 1);
      const main = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
      const padded = set.filter((p) => p.padded && cm(p) === 0);
      const bad = set.filter((p) => cm(p) <= 0 || !near(cm(p), vkr ? 1.25 : main, 0.03));
      const label = (p: Para) => (cm(p) === 0 ? 'без отступа' : cm(p) < 0 ? `выступ ${num(-cm(p), 2)} см` : `${num(cm(p), 2)} см`);
      if (set.length) {
        add('indent', 'Абзацный отступ', vkr ? 'п. 6.1' : 'п. 5.3.7',
          vkr ? 'Одинаковый по всему тексту, 1,25 см' : 'Одинаковый по всему тексту, равен пяти знакам', bad.length ? 'fail' : 'ok',
          `${shares(set, label)}${bad.length ? `. Расходится в ${inParas(bad.length)}` : ''}${padded.length ? `. Отступ набран табуляцией или пробелами: ${padded.length} ${plural(padded.length, 'абзац', 'абзаца', 'абзацев')}` : ''}`,
          examples(bad));
      }
    }
  } else {
    add('body', 'Основной текст', vkr ? 'п. 6.1' : 'п. 5.3', 'Кегль, интервал и отступ проверяются по абзацам от 80 знаков', 'note',
      'Абзацев основного текста не найдено: возможно, страницы вставлены изображениями или текст стоит в таблицах');
  }

  // Номера страниц
  {
    const want = vkr ? 'footer' : 'header';
    const clause = vkr ? 'п. 6.3' : 'п. 5.3.8';
    const required = vkr ? 'Внизу по центру, арабскими цифрами, сквозная нумерация' : 'Вверху по центру, сквозная нумерация';
    const any = sections.some((s) => s.header !== 'none' || s.footer !== 'none');
    if (!any) add('pages', 'Номера страниц', clause, required, 'fail', 'Поле с номером страницы в колонтитулах не найдено');
    else {
      const fails: string[] = [];
      const notes: string[] = [];
      const numbered = sections.filter((s) => s.header !== 'none' || s.footer !== 'none');
      if (numbered.some((s) => s[want] === 'none')) fails.push(vkr ? 'номер стоит вверху страницы' : 'номер стоит внизу страницы');
      if (numbered.some((s) => s[want] === 'side')) fails.push('номер стоит не по центру');
      if (numbered.some((s) => s[want] === 'unclear')) notes.push('номер стоит в надписи или после табуляции, положение по центру проверьте вручную');
      const missing = sections.slice(1).filter((s) => s.header === 'none' && s.footer === 'none').length;
      if (missing) fails.push(`без номеров страниц ${missing} ${plural(missing, 'раздел', 'раздела', 'разделов')} Word`);
      if (sections.slice(1).some((s) => s.start !== undefined && s.start <= 1)) fails.push('внутри документа нумерация начинается заново');
      if (numbered.some((s) => !['decimal', 'numberInDash'].includes(s.fmt))) fails.push('номера не арабскими цифрами');
      add('pages', 'Номера страниц', clause, required, fails.length ? 'fail' : notes.length ? 'note' : 'ok',
        fails.length || notes.length ? listed([...fails, ...notes]) : vkr ? 'Внизу по центру' : 'Вверху по центру');
      add('title', 'Номер на титульном листе', clause, 'Титульный лист считается первой страницей, номер на нём не ставится',
        sections[0]!.firstPage ? 'fail' : 'ok',
        sections[0]!.firstPage ? 'Номер стоит на первой странице файла' : 'На первой странице номера нет');
    }
  }

  // Заголовки
  {
    const heads = paras.filter((p) => p.heading && p.text && !p.inTable);
    const clause = vkr ? 'п. 6.2' : 'п. 5.3.5';
    const required = vkr ? 'Без точки в конце' : 'По центру страницы, без точки в конце';
    if (!heads.length) {
      add('headings', 'Заголовки', clause, required, 'note', 'Стили «Заголовок» в файле не применены, поэтому заголовки не проверены');
    } else {
      const dots = heads.filter((p) => /[^.]\.$/.test(p.text));
      const side = vkr ? [] : heads.filter((p) => p.jc !== 'center');
      const issues = [
        ...(dots.length ? [`с точкой в конце: ${dots.length}`] : []),
        ...(side.length ? [`не по центру: ${side.length}`] : []),
      ];
      add('headings', 'Заголовки', clause, required, issues.length ? 'fail' : 'ok',
        issues.length ? `${issues.join('; ')}. Всего заголовков: ${heads.length}` : `Проверено заголовков: ${heads.length}`,
        examples([...new Set([...dots, ...side])]));
    }
  }

  // Таблицы и рисунки
  const captionParas = new Set([...tables, ...figures].map((c) => c.para));
  const prose = paras.filter((p) => !p.toc && !captionParas.has(p) && !/^(продолжение|окончание)\s/iu.test(p.text)).map((p) => p.text).join('\n');
  for (const kind of ['table', 'figure'] as const) {
    const list = kind === 'table' ? tables : figures;
    const name = kind === 'table' ? 'Таблицы' : 'Рисунки';
    const many = kind === 'table' ? 'таблиц' : 'рисунков';
    const clause = vkr ? (kind === 'table' ? 'п. 6.6' : 'п. 6.5') : (kind === 'table' ? 'п. 5.3.10' : 'п. 5.3.9');
    const order = 'Арабскими цифрами, сквозная или в пределах раздела';
    if (!list.length) {
      const has = kind === 'table' ? model.blocks.includes('table') : paras.some((p) => p.drawing);
      if (has) {
        add(`${kind}-order`, `${name}: нумерация`, clause, order, 'note',
          `Подписей вида «${kind === 'table' ? 'Таблица' : 'Рисунок'} 1» не найдено, а ${kind === 'table' ? 'таблицы' : 'изображения'} в файле есть`);
      }
      continue;
    }
    const issues = sequenceIssues(list.map((c) => c.number));
    add(`${kind}-order`, `${name}: нумерация`, clause, order, issues.length ? 'fail' : 'ok',
      issues.length ? listed(issues) : `Подписей ${many}: ${list.length}, номера идут подряд`);

    const refs = mentioned(prose, kind);
    const lost = [...new Set(list.map((c) => c.number))].filter((n) => !refs.has(n));
    add(`${kind}-refs`, `${name}: ссылки в тексте`, clause, `В тексте есть ссылка на каждый номер`, lost.length ? 'fail' : 'ok',
      lost.length ? `Не найдены ссылки на номера: ${lost.slice(0, 12).join(', ')}${lost.length > 12 ? ` и ещё ${lost.length - 12}` : ''}` : 'Ссылки есть на все номера');

    // Вид подписи задан в самом ГОСТ 7.32; у диссертации он отнесён к ГОСТ 2.105
    if (vkr) {
      const rules: [string, (c: Caption) => boolean][] = kind === 'table'
        ? [
          ['подпись под таблицей', (c) => c.place === 'after'],
          ['нет тире между номером и названием', (c) => !!c.rest.trim() && !/^\s*[–—−]\s*\S/u.test(c.rest)],
          ['точка в конце', (c) => /[^.]\.$/.test(c.rest.trim())],
          ['не слева', (c) => ['center', 'right', 'end'].includes(c.para.jc)],
          ['с абзацным отступом', (c) => mm(c.para.first) > 1 && !['center', 'right', 'end'].includes(c.para.jc)],
        ]
        : [
          ['подпись над рисунком', (c) => c.place === 'before'],
          ['«Рис.» вместо «Рисунок»', (c) => !/^рисунок/iu.test(c.text)],
          ['нет тире между номером и названием', (c) => !!c.rest.trim() && !/^\s*[–—−]\s*\S/u.test(c.rest)],
          ['точка в конце', (c) => /[^.]\.$/.test(c.rest.trim())],
          ['не по центру', (c) => c.para.jc !== 'center' && !c.para.inBox],
        ];
      const hits = rules.map(([label, test]) => ({ label, bad: list.filter(test) })).filter((r) => r.bad.length);
      const wrong = new Set(hits.flatMap((h) => h.bad));
      add(`${kind}-caption`, `${name}: вид подписи`, clause,
        kind === 'table' ? 'Над таблицей слева без отступа: «Таблица 1 — Название», без точки в конце' : 'Под рисунком по центру: «Рисунок 1 — Название», без точки в конце',
        hits.length ? 'fail' : 'ok',
        hits.length ? hits.map((h) => `${h.label}: ${h.bad.length}`).join('; ') : `Проверено подписей: ${list.length}`,
        [...wrong].slice(0, 3).map((c) => short(c.text)));
    }
  }

  return { standard, checks, paragraphs: body.length };
}

/** Абзацы, признак которых отличается от самого частого. */
function minority<T>(paras: Para[], pick: (p: Para) => T): Para[] {
  const sums = new Map<T, number>();
  for (const p of paras) sums.set(pick(p), (sums.get(pick(p)) ?? 0) + p.text.length);
  const main = [...sums].sort((a, b) => b[1] - a[1])[0]?.[0];
  return paras.filter((p) => pick(p) !== main);
}

/** Отчёт текстом — для кнопки «Скопировать замечания». */
export function reportText(report: Report): string {
  const rows = report.checks.filter((c) => c.status !== 'ok').map((c, i) =>
    [`${i + 1}. ${c.title}${c.status === 'note' ? ' (проверьте вручную)' : ''}`, `   В файле: ${c.found}`, `   Требование, ${c.clause}: ${c.required}`,
      ...c.examples.map((e) => `   Место: «${e}»`)].join('\n'));
  return `Проверка оформления по ${STANDARDS[report.standard].code}\n\n${rows.length ? rows.join('\n') : 'Расхождений в проверенных параметрах не найдено.'}`;
}
