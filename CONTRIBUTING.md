# Как вносить правки

Проект устроен не как обычное приложение на Next.js: страницы не пишутся
руками. Прочитайте этот файл до первой правки — иначе проверка в CI
гарантированно упадёт.

## Главное правило: правится макет, а не компонент

Источник правды по разметке и оформлению — файлы `design/*.dc.html`. Из них
конвертером `tools/dc-to-tsx.mjs` порождаются компоненты
`app/src/components/pages/*.tsx`. Эти компоненты **перезаписываются при каждом
переносе**, поэтому правка, внесённая прямо в `.tsx`, исчезнет и вдобавок
уронит сборку: CI переносит макеты заново и сверяет результат с тем, что
лежит в репозитории.

Соответствие восемнадцати макетов и компонентов:

| Макет | Компонент | Маршрут |
|---|---|---|
| `design/StartPage.dc.html` | `StartPage.tsx` | `/` |
| `design/MainPage.dc.html` | **`PostgradPage.tsx`** | `/main` |
| `design/StudentsPage.dc.html` | `StudentsPage.tsx` | `/students` |
| `design/BusinessPage.dc.html` | `BusinessPage.tsx` | `/business` |
| `design/OfferPage.dc.html` | `OfferPage.tsx` | `/offer` |
| `design/PrivacyPage.dc.html` | `PrivacyPage.tsx` | `/privacy` |
| `design/ConsentPage.dc.html` | `ConsentPage.tsx` | `/consent` |
| `design/NotFoundPage.dc.html` | `NotFoundPage.tsx` | любой несуществующий адрес |
| `design/ExpertsPage.dc.html` | `ExpertsPage.tsx` | `/experts` |
| `design/ToolsPage.dc.html` | `ToolsPage.tsx` | `/tools` |
| `design/CheckPage.dc.html` | `CheckPage.tsx` | `/proverka-oformleniya` |
| `design/ContactsPage.dc.html` | `ContactsPage.tsx` | `/contacts` |
| `design/CandidatePage.dc.html` | `CandidatePage.tsx` | `/kandidatskaya-dissertaciya` |
| `design/NiokrPage.dc.html` | `NiokrPage.tsx` | `/niokr` |
| `design/MasterPage.dc.html` | `MasterPage.tsx` | `/magisterskaya-dissertaciya` |
| `design/ArticlePage.dc.html` | `ArticlePage.tsx` | `/statya-vak` |
| `design/NormPage.dc.html` | `NormPage.tsx` | `/normokontrol` |
| `design/PatentPage.dc.html` | `PatentPage.tsx` | `/patent` |
| `design/GrantPage.dc.html` | `GrantPage.tsx` | `/grant` |
| `design/PredefensePage.dc.html` | `PredefensePage.tsx` | `/predzashchita-dissertacii` |
| `design/ExpertisePage.dc.html` | `ExpertisePage.tsx` | `/ekspertiza-dissertacii` |
| `design/DefensePage.dc.html` | `DefensePage.tsx` | `/zashchita-diploma` |
| `design/RemarksPage.dc.html` | `RemarksPage.tsx` | `/zamechaniya-k-diplomu` |
| `design/RazboryPage.dc.html` | `RazboryPage.tsx` | `/razbory` |
| `design/RazborPage.dc.html` | `RazborPage.tsx` | `/razbory/<статья>` |

Статьи «Разборов» (Р-1100, на сайте «Статьи», Р-1102) — не макеты, а тексты `design/razbory/*.md`; обложка
статьи — `design/assets/razbory/<статья>.webp` и её копия в
`app/public/assets/razbory/`. После правки текста выполните
`node tools/razbory.mjs` (его же выполняет `sync-check.sh`): он переписывает
`app/content/razbory*.generated.ts`.

Обратите внимание на вторую строку: макет называется `MainPage`, компонент —
`PostgradPage`, а маршрут — `/main`. Это историческое расхождение, менять его
сейчас дороже, чем помнить.

Формат `.dc.html` и приёмы работы с ним описаны в `design/HANDOFF.md`.
Действующая дизайн-система — в `docs/DESIGN-SYSTEM.md`.

## Перенос макетов в код

После правки любого `design/*.dc.html` выполните из корня репозитория:

```bash
for t in "StartPage:StartPage:landing" \
         "MainPage:PostgradPage:postgrad" \
         "StudentsPage:StudentsPage:students" \
         "BusinessPage:BusinessPage:business" \
         "OfferPage:OfferPage:landing" \
         "PrivacyPage:PrivacyPage:landing" \
         "ConsentPage:ConsentPage:landing" \
         "NotFoundPage:NotFoundPage:landing" \
         "ExpertsPage:ExpertsPage:landing" \
         "ToolsPage:ToolsPage:tools" \
         "CheckPage:CheckPage:proverka-oformleniya" \
         "ContactsPage:ContactsPage:contacts" \
         "CandidatePage:CandidatePage:kandidatskaya-dissertaciya" \
         "NiokrPage:NiokrPage:niokr" \
         "MasterPage:MasterPage:magisterskaya-dissertaciya" \
         "ArticlePage:ArticlePage:statya-vak" \
         "NormPage:NormPage:normokontrol" \
         "PatentPage:PatentPage:patent" \
         "GrantPage:GrantPage:grant" \
         "PredefensePage:PredefensePage:predzashchita-dissertacii" \
         "ExpertisePage:ExpertisePage:ekspertiza-dissertacii" \
         "DefensePage:DefensePage:zashchita-diploma" \
         "RemarksPage:RemarksPage:zamechaniya-k-diplomu" \
         "RazboryPage:RazboryPage:landing" \
         "RazborPage:RazborPage:landing"; do
  IFS=: read -r src name source <<< "$t"
  node tools/dc-to-tsx.mjs "design/$src.dc.html" \
    "app/src/components/pages/$name.tsx" "$name" "$source"
done
```

Полученные `.tsx` коммитятся вместе с макетом. Ровно эту же команду выполняет
CI, а затем требует `git diff --exit-code`.

## Что проверить до отправки

Из каталога `app/`:

```bash
npm run typecheck     # проверка типов
npm test              # проверки без базы, их же гоняет CI
npm run test:db       # то же вместе с проверками на PostgreSQL
npm run build         # рабочая сборка
npm run build:preview # статическая витрина
```

Автоматические проверки лежат в `app/tests/`: `npm test` — 2669 проверок
без базы, `npm run test:db` — 2946, из них 277 на настоящей PostgreSQL
(адрес базы из `app/.env`). CI выполняет `npm test` на каждом запросе на
слияние. Облик проверяется вручную и инструментально: axe-core на семи
страницах, переполнения на ширинах 360, 390, 414, 480, 768, 1024 и 1440 px
(`docs/DESIGN-SYSTEM.md`, раздел 6), отправка заявок со всех двадцати двух форм (восемь прежних и четырнадцать
своих форм посадочных, «Контактов», «Инструментов», Р-1046, и проверки оформления, Р-1101),
обход клавиатурой. Снимки кабинета обходятся на 1100, 1280, 1440, 1920, 390
и 360 px (Р-320). Порядок описан в `docs/PLAN.md`, раздел 5.

Линтера в проекте нет намеренно: `next lint` объявлен устаревшим, а отдельная
настройка ESLint пока не заводилась.

## Правила, которые не обсуждаются в запросе на слияние

Они приняты решениями в `docs/DECISIONS.md` и обойти их правкой нельзя.

1. **Бэкенд не меняется правками вида.** Схема базы, миграции,
   `app/src/app/api/` и `app/src/lib/` трогаются только отдельным решением с
   явной причиной.
2. **Состав полей форм заморожен.** Поля, порядок, валидация, тексты галочек
   согласия и версия текста согласия менять нельзя: на них завязан журнал
   согласий по 152-ФЗ. Внешний вид формы менять можно.
3. **Юридические страницы** `/offer`, `/privacy`, `/consent` — только палитра
   и шрифты. Текст, нумерация разделов и даты редакций не меняются ни на
   символ: тексты согласованы юристом, пометка «Проект документа» снята
   решением Р-109 и не возвращается. Новая редакция выпускается только
   решением заказчика — с номером в `docs/DECISIONS.md`, новой датой и
   версией, а у согласия ещё и с новым `CONSENT_VERSION`; так выпущена
   редакция 1.1 согласия без отметки о рекламных сообщениях (Р-495).
4. **Библиотеки анимации не подключаются** — решение Р-50. Движение задаётся
   средствами CSS.
5. **Зависимости не добавляются без отдельного решения.** Каждый новый пакет
   в производственной ветке — это поверхность цепочки поставок на проекте,
   который принимает персональные данные.

## Оформление запроса на слияние

Опишите, что изменилось и почему; приложите результаты проверок из раздела
выше. Если правка меняет облик страницы — приложите снимок до и после.
Решения по существу записываются в `docs/DECISIONS.md` отдельным пунктом:
там фиксируется разбор, а не только результат.
