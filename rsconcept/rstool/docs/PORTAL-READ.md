# Portal: чтение схем

Как по ссылке Portal получить метаданные или полную КС. Для чтения используй настроенный MCP, авторизованный REST-клиент или `PortalClient` из `@rsconcept/rstool/portal`. Когда нужно работать с содержимым КС, передай ответ `/details` в `importData`.

Карта всех маршрутов — [PORTAL-API.md](PORTAL-API.md). Публикация — [PORTAL-PUBLISH.md](PORTAL-PUBLISH.md), модели — [PORTAL-MODELS.md](PORTAL-MODELS.md), ОСС — [PORTAL-OSS.md](PORTAL-OSS.md).

## Хосты

- UI: `https://portal.acconcept.ru/`
- REST API: `https://api.portal.acconcept.ru/`

## Пути

- `/rsforms/:id` в UI → `GET /api/rsforms/:id` для метаданных.
- Полная КС → `GET /api/rsforms/:id/details`.
- Версия КС → `GET /api/library/:id/versions/:version`.
- Список доступных объектов → `GET /api/library/active`.
- Поиск по тексту в схемах/ОСС/моделях → `GET /api/library/context-search?q=...`.
- Метаданные объектов по id → `GET /api/library/by-ids?ids=856,1203`.
- ОСС → `GET /api/oss/:id` и соседние routes viewset.
- Модель → `GET /api/models/:id`.
- OpenAPI JSON → `GET https://api.portal.acconcept.ru/schema`.

Для UI-ссылки `https://portal.acconcept.ru/rsforms/856` агент должен ходить на:

```text
GET https://api.portal.acconcept.ru/api/rsforms/856
GET https://api.portal.acconcept.ru/api/rsforms/856/details
```

Не переноси UI query/hash вроде `?tab=editor`.

## Доступ

**Для агентов** есть выделенный API под `/api/agents/*` с авторизацией по **API-ключу**
(`Authorization: Bearer rcp_…`). Ключи выдаёт пользователь в профиле Portal (вкладка «API keys»).
В браузерных маршрутах (`/api/rsforms`, `/api/library` и подобных) закрытый доступ определяется сессией Portal, а защищённая запись требует CSRF. API-ключ передавай на маршруты `/api/agents`.

Запросы **без** авторизации к публичному REST видят только объекты с `access_policy: "public"`
в общих разделах (`/S`, `/L`). Это касается `context-search`, `by-ids`, `GET /api/rsforms/:id`
и `/details`.

- Недоступная схема → `403` на прямой запрос; в `by-ids` такой id **пропускается**.
- Личные (`/U`) и проектные (`/P`) объекты через анонимный API **не читаются**, даже если
  пользователь дал UI-ссылку.
- Если нужны только `title`, `alias`, `description`, `owner`, `access_policy`, не запрашивай `/details`.

В браузере Portal использует Django session (`SessionAuthentication`). **Не предлагай
пользователю передавать session cookie агенту** — для curl/скриптов это нерабочий путь
(cookie привязан к браузеру, истекает, не предназначен для машинного доступа).

### API-ключи для прямого REST

1. Пользователь создаёт ключ в профиле и получает секрет `rcp_<prefix>_<secret>` **один раз**.
   Для просмотра выбери «Только чтение». Для создания, правки, сохранения версий и публикации схем выбери «Чтение и запись».
2. Агент передаёт `Authorization: Bearer <секрет>` на маршруты `/api/agents/...`.
3. Ключ действует от имени пользователя (те же права Owner/Editor на содержимое).
   Расположение и `access_policy` меняет только владелец или staff — через
   `PATCH /api/agents/library/:id/set-location` и `set-access-policy`, не через
   `/api/library`. Отключённый аккаунт ключ не принимает.
4. Мутации пишутся в журнал в профиле: код действия, статус и текст запроса, обрезанный до 4000 символов. Секрет ключа в журнал не попадает. Отказы `429` и чтения не пишутся. Строки старше 30 дней удаляются, сама очистка запускается не чаще раза в 7 дней. Оба срока задаются окружением: `AGENT_LOG_RETENTION_DAYS` и `AGENT_LOG_CLEANUP_INTERVAL_DAYS`.

Для закрытой КС через рабочий RSTool MCP Концепта пользователь входит в Portal из MCP-клиента. Хосты с привязкой API-ключа выдают `connectionPage`. Если подключение недоступно, владелец может предоставить экспорт КС для импорта в rstool. [Подключение MCP через OAuth](../skills/rs-portal/SKILL.md#подключение-через-oauth)

### Проверка доступа до записи

`GET /api/agents/library/:id/access` возвращает название, шифр, путь, видимость, владельца и редакцию, а также `can_write` и `can_publish_schema`. Для публичной цели вызывай его анонимно. Для закрытой цели используй ключ с `read`. Поле `can_write` дополнительно учитывает `write` и права на объект. `can_publish_schema` учитывает возможность подготовить снимок и ограничения на связанную КС. Для недоступной и отсутствующей цели сервер возвращает `404`.

В HTTP MCP `portal_preflight` проверяет подключение, актуальные данные `/api/agents/me`, права и метаданные цели. При `nextAction: reauthorize_mcp` повтори OAuth-вход и сверь разрешённые права. При ошибке привязки API-ключа используй `connectionPage` нужного проекта, если она есть. `PORTAL_NETWORK`, `PORTAL_TLS` и `PORTAL_KEY_REJECTED` различают сеть, TLS и `401` от Portal. `PORTAL_KEY_SCOPE` относится к проверенной политике полномочий, `PORTAL_OBJECT_RESTRICTED` — к читаемому объекту с подтверждённым ограничением на запись. При `PORTAL_CONFLICT` перечитай редакцию, при `PORTAL_RATE_LIMITED` учти `retryAfter`, если оно есть. Доступные инструменты перечислены в каталоге MCP. `401` при подключении к MCP относится к авторизации транспорта.

## Список и контекстный поиск в библиотеке

Чтобы найти схему по термину, формуле или названию, не перебирай все id подряд.
Бэкенд и UI используют контекстный поиск по вложенным текстовым полям.

### Полный список доступных объектов

```text
GET /api/library/active
```

Возвращает массив метаданных (`id`, `item_type`, `title`, `alias`, `description`, `location`,
`access_policy`, `visible`, …) для объектов, доступных текущему пользователю: публичные в `/S` и
`/L`, собственные и те, где пользователь редактор. Анониму — только публичные в общих разделах.

Для агентов обычно достаточно `context-search`; полный `active` нужен, если требуется обойти
все объекты без текстового фильтра.

### Контекстный поиск

```text
GET /api/library/context-search?q=<текст>&search_fields=<поля>&location=<путь>&subfolders=0|1&item_type=<тип>&admin=0|1
```

Поле `ids` содержит идентификаторы объектов библиотеки (КС, ОСС, RSModel), у которых найдено
совпадение хотя бы в одном из указанных полей. Пустой или пробельный `q` даёт пустой список.
Поиск работает с кириллицей и не учитывает регистр.

Веб-интерфейс также получает `snippets` с коротким фрагментом текста для каждого совпавшего
объекта, например `{"ids":[856],"snippets":{"856":"Роль сотрудника"}}`.
У агентского маршрута `/api/agents/library/context-search` в ответе только `ids`.

| Параметр        | Обязателен | Описание                                                |
| --------------- | ---------- | ------------------------------------------------------- |
| `q`             | да\*       | Подстрока для поиска (\*пустой → пустой ответ)          |
| `search_fields` | нет        | Список полей через запятую; по умолчанию — все          |
| `location`      | нет        | Путь папки (`/S`, `/U/Проект`, …); см. ниже             |
| `subfolders`    | нет        | `1`/`true` — включать вложенные папки; по умолчанию `0` |
| `item_type`     | нет        | `rsform`, `oss` или `rsmodel` — ограничить тип объекта  |
| `admin`         | нет        | `1`/`true` — искать по всей библиотеке (только staff)   |

Допустимые значения `search_fields`:

| Поле                | Где ищет                                          |
| ------------------- | ------------------------------------------------- |
| `alias`             | Шифр объекта и конституент                        |
| `title`             | Название объекта                                  |
| `description`       | Описание объекта                                  |
| `term`              | Термин конституенты (`term_raw`, `term_resolved`) |
| `definition_formal` | Формальное определение, ручная типизация          |
| `definition_text`   | Текстовое определение конституенты                |
| `convention`        | Соглашение конституенты                           |
| `operation`         | Операции ОСС (alias, title, description)          |
| `block`             | Блоки ОСС (title, description)                    |

Для КС по термину или формуле обычно не указывай `search_fields` (все поля) или явно:
`search_fields=term,definition_formal,title`.

### Префиксы `location`

Путь хранится в поле `location` каждого объекта. Папка в интерфейсе является группировкой по этому пути, а не отдельным объектом с ID. Для размещения новой КС достаточно передать нужный `location` при её создании, см. [PORTAL-PUBLISH.md](PORTAL-PUBLISH.md) §«Новая КС». Корневые префиксы:

| Префикс | Значение                                     |
| ------- | -------------------------------------------- |
| `/S`    | Общие (COMMON), публичные схемы для анонимов |
| `/L`    | Библиотека (LIBRARY), staff                  |
| `/U`    | Личное пространство пользователя             |
| `/P`    | Проекты                                      |

Вложенные папки: `/U/Мой проект/Подпапка`.

- без `subfolders` (по умолчанию) — только объекты с точным совпадением `location`;
- с `subfolders=1` — объекты в папке и во всех вложенных (`/U/Проект`, `/U/Проект/Подпапка`, …).

Параметр `item_type` сужает поиск до КС (`rsform`), ОСС (`oss`) или моделей (`rsmodel`).
Для поиска только концептуальных схем удобно: `item_type=rsform`.

### Метаданные по списку id

После `context-search` не нужно запрашивать всю библиотеку (`/active`) или каждый объект отдельно.

```text
GET /api/library/by-ids?ids=<id1>,<id2>,...
```

Ответ — массив метаданных в том же формате, что и `GET /api/library/active`:
`id`, `item_type`, `title`, `alias`, `description`, `location`, `access_policy`, `visible`, …

| Параметр | Описание                |
| -------- | ----------------------- |
| `ids`    | Список id через запятую |

Правила доступа те же, что у `context-search` и `active`: недоступные id **пропускаются**
(не ошибка, не `403` на весь запрос). Порядок элементов в ответе совпадает с порядком id
в запросе. Пустой `ids` → `[]`.

Для одной КС по-прежнему можно `GET /api/rsforms/:id`; для нескольких результатов поиска
удобнее `by-ids`, затем `GET /api/rsforms/:id/details` только для выбранных КС.

### Примеры curl

Публичный поиск по термину (без авторизации):

```bash
curl.exe -s "https://api.portal.acconcept.ru/api/library/context-search?q=множество"
```

Только в названиях и шифрах:

```bash
curl.exe -s "https://api.portal.acconcept.ru/api/library/context-search?q=логика&search_fields=title,alias"
```

Только КС в общем разделе и подпапках:

```bash
curl.exe -s "https://api.portal.acconcept.ru/api/library/context-search?q=множество&location=/S&subfolders=1&item_type=rsform"
```

Типичный пайплайн агента — найти id, затем метаданные и при необходимости полную КС:

```bash
# 1. Поиск
curl.exe -s "https://api.portal.acconcept.ru/api/library/context-search?q=множество"

# 2. Метаданные найденных объектов (подставь ids из шага 1)
curl.exe -s "https://api.portal.acconcept.ru/api/library/by-ids?ids=856,1203"

# 3. Полная КС для переноса в rstool (только для выбранной схемы)
curl.exe -s "https://api.portal.acconcept.ru/api/rsforms/856/details"
```

## Формат `GET /api/rsforms/:id/details`

Ответ содержит метаданные объекта библиотеки и массив `items[]` с конституентами.
Для анализа КС обычно нужны только корневые `title`, `alias`, `description` и поля каждой конституенты.

| Portal JSON           | `rstool`                 | Примечание                                            |
| --------------------- | ------------------------ | ----------------------------------------------------- |
| `id`                  | `draft.id`               | Стабильный id внутри сессии                           |
| `alias`               | `draft.alias`            | `X1`, `C1`, `S1`, `D1`, `F1`, `P1`, `A1`, `T1`        |
| `cst_type`            | `draft.cstType`          | Значения совпадают с `CstType`                        |
| `definition_formal`   | `draft.definitionFormal` | Пустая строка допустима только для `basic`/`constant` |
| `term_raw`            | `draft.term`             | Для редактирования сохраняй raw, не resolved          |
| `definition_raw`      | `draft.definitionText`   | Для редактирования сохраняй raw, не resolved          |
| `convention`          | `draft.convention`       | Соглашение, не формальная проверка                    |
| `term_resolved`       | не переносить            | Только отображение после resolver                     |
| `definition_resolved` | не переносить            | Только отображение после resolver                     |
| `typification_manual` | `draft.typificationManual` | Хранится в сессии и возвращается `exportPortal`       |
| `term_forms`          | `draft.termForms`          | Хранится в сессии и возвращается `exportPortal`       |
| `crucial`             | `draft.crucial`            | Хранится в сессии и возвращается `exportPortal`       |
| `value_is_property`   | `draft.valueIsProperty`    | Хранится в сессии и возвращается `exportPortal`       |

`attribution` тоже хранится в сессии и возвращается `exportPortal`. `inheritance`, `oss`, `models`, `versions`, `editors` полезны для контекста Portal, но не нужны для базовой проверки ЯРЭ в `rstool`.

## Как перенести КС в rstool

1. Получи `GET /api/rsforms/:id/details`.
2. Вызови `importData(JSON.stringify(payload))` — auto определит `portal-details`; для Load from JSON — `importData(payload, 'portal-schema')`.
3. Проверь `listDiagnostics()` (после `importData` сессия уже текущая).
4. Работай локально: анализ, правки, вычисления, маленькая КМ.
5. Для сохранения рабочей сессии используй `exportSession`.
6. Для загрузки схемы обратно в Portal используй `exportPortal({ kind: 'schema' })`.

Альтернатива: `createSession` + `applySchemaPatch` с массивом `items`.

Portal JSON из `/details` **не является** форматом `exportSession`; используй `importData`, не передавай его как session export.

Минимальный импорт:

```ts
const session = tool.importData(JSON.stringify(portal));
tool.listDiagnostics();
```

Пакетный маппинг через `applySchemaPatch`:

```ts
const session = tool.createSession({
  title: portal.title,
  alias: portal.alias,
  comment: portal.description
});

tool.applySchemaPatch(
  {
    items: portal.items.map(item => ({
      id: item.id,
      alias: item.alias,
      cstType: item.cst_type,
      definitionFormal: item.definition_formal ?? '',
      term: item.term_raw ?? '',
      definitionText: item.definition_raw ?? '',
      convention: item.convention ?? '',
      crucial: item.crucial ?? false,
      termForms: item.term_forms ?? [],
      typificationManual: item.typification_manual ?? '',
      valueIsProperty: item.value_is_property ?? false
    }))
  },
  session.sessionId
);
```

`applySchemaPatch` не принимает `attribution`. Чтобы атрибуции дошли до `exportPortal`, загружай схему через `importData`.

## Практика для агентов

- Запрашивай API host, а не UI host: `https://api.portal.acconcept.ru/api/...`.
- Для чтения от имени пользователя используй `/api/agents/...` и Bearer API-ключ.
- Без ключа REST анонима = только **публичные** схемы в `/S` и `/L`.
- Для непубличной КС без ключа проси JSON (`/details`) или публикацию схемы — не cookie.
- Сначала бери метаданные, если нужно только название или доступность схемы.
- Для больших схем используй увеличенный таймаут. В PowerShell вызывай `curl.exe`,
  а не alias `curl` (`Invoke-WebRequest`), если нужен CLI-синтаксис curl.

### Windows: кодировка в скриптах пайплайна

На Windows консоль по умолчанию часто **cp1251**; Python `print` падает с `UnicodeEncodeError`
на символах вне этой таблицы (стрелки `→`, математика в логах и т.п.). Если `print` стоит
**до** следующего шага пайплайна (например вызова `npx tsx`), скрипт оборвётся и артефакт
не обновится.

- **Запись JSON** — всегда UTF-8; для символов ЯРЭ в формулах не экранируй Unicode в JSON:

```python
path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding='utf-8')
```

- **Чтение** — `encoding='utf-8'`; для fetch API предпочитай `urllib` / `requests`, не
  `Out-File` без явной UTF-8 в PowerShell.
- **Логи в `print`** — ASCII (`->`, `...`) или только id/alias без математики; не полагайся
  на то, что консоль UTF-8.
- При необходимости Unicode в stdout: `PYTHONIOENCODING=utf-8` или `sys.stdout.reconfigure(encoding='utf-8')`
  (Python 3.7+), но для агентских скриптов проще держать вывод в ASCII.

## Не делай

- Не парси HTML SPA.
- Не запрашивай UI напрямую, используй преобразованные API запросы.
- Не предлагай авторизацию через session cookie или `sessionid` в curl.
- Не передавай `/details` JSON в `importData` с `kind: 'session'`.
- Не запрашивай `/details`, если нужны только метаданные.
