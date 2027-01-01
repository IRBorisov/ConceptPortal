# ЯРЭ и rstool — справочник

Контракт библиотеки, stdio, HTTP RPC и MCP для агентов. Запуск — [SKILL.md](SKILL.md), этапы работы — [маршрутизатор rstool](../rstool/SKILL.md), примеры — [EXAMPLES.md](EXAMPLES.md).

## Контракт rstool

Контракт `4.1.0` (`CONTRACT_VERSION`) добавляет `previewStructure`. Для библиотеки импортируй `RSToolAgent` из `@rsconcept/rstool`. Точки входа для клиентов и хостов — `/wrapper`, `/http`, `/portal`, `/hosting`. [Настройка хоста](../../README.md#trusted-storage-lifecycle-hooks).

Методы сессии используют текущую сессию или явный `sessionId`. Создать сессию могут `createSession`, `ensureSession`, `importData` и `applySchemaPatch`. Без текущей сессии `getCurrentSession()` возвращает `null`, а операции, требующие её, выдают `NO_CURRENT_SESSION`. Неизвестный явный ID даёт `SESSION_NOT_FOUND`. Stdio и MCP сохраняют коды `RSToolError`.

### Методы library API

| Метод                                          | Назначение                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| `ensureSession(initial?)`                      | Вернуть текущую сессию или создать новую                           |
| `createSession(initial?)`                      | Новая in-memory сессия (становится текущей)                        |
| `getCurrentSession()`                          | Текущая активная сессия или `null`                                 |
| `setCurrentSession(sessionId)`                 | Сделать сессию текущей                                             |
| `applySchemaPatch(input, sessionId?)`          | Единственный путь правки схемы                                     |
| `getSessionState(detail?, sessionId?)`         | `summary` (default) или `full`                                     |
| `listDiagnostics(filters?, sessionId?)`        | Активные диагностики                                               |
| `analyzeExpression(input, sessionId?)`         | Разбор без сохранения                                              |
| `previewStructure({ constituentId }, sessionId?)` | Раскрытие структуры без сохранения                              |
| `commitStep(message?, sessionId?)`             | Ревизия                                                            |
| `exportSession(sessionId?)`                    | JSON-строка сессии                                                 |
| `exportPortal({ kind, format? }, sessionId?)`  | Portal Load from JSON                                              |
| `importData(payload, kind?)`                   | Импорт сессии / Portal                                             |
| `setModelValues({ set?, clear? }, sessionId?)` | Значения модели (**async** — `await`)                              |
| `getModelState(sessionId?)`                    | Состояние интерпретации                                            |
| `evaluate(input, sessionId?)`                  | Scratch или конституента                                           |
| `recalculateModel(sessionId?)`                 | Пересчёт производных                                               |
| `restoreOrder(sessionId?)`                     | Упорядочить конституенты (топология + семантика)                   |
| `synthesize(input, sessionId?)`                | Синтез (встраивание): слить другую сессию + таблица отождествлений |

Служебные (stdio / MCP): `ping` / `pong`+`contractVersion`; `methods` / `list_methods`.

### Целостность сессий

Дожидайся каждой записи. `setModelValues` работает с копией. Чтения видят последнее сохранённое состояние. Если за это время сессия изменилась, запись отклоняется с `Session changed during model update; read the current state and retry`. Перечитай сессию. Разные сессии независимы. Stdio и MCP по умолчанию выполняют вызовы последовательно.

Для `new RSToolAgent({ persistenceDir })` используй одного агента на каталог. Файл сессии и `_current.json` заменяются атомарно по отдельности. [Гарантии записи и ограничения ID](../../README.md#session-integrity).

### Library ↔ stdio ↔ MCP

В stdio используй `camelCase`, в MCP — `snake_case`. Передавай поля метода и `sessionId` на одном уровне без обёртки `input`. MCP возвращает объект в `structuredContent` и JSON-тексте. В `structuredContent.error` проверяй `code` и `message`. Обычная ошибка исполнения — `TOOL_EXECUTION_FAILED`.

| Library / stdio     | MCP tool              |
| ------------------- | --------------------- |
| `ping`              | `ping`                |
| `methods`           | `list_methods`        |
| `ensureSession`     | `ensure_session`      |
| `createSession`     | `create_session`      |
| `getCurrentSession` | `get_current_session` |
| `setCurrentSession` | `set_current_session` |
| `applySchemaPatch`  | `apply_schema_patch`  |
| `getSessionState`   | `get_session_state`   |
| `listDiagnostics`   | `list_diagnostics`    |
| `analyzeExpression` | `analyze_expression`  |
| `previewStructure`  | `preview_structure`   |
| `commitStep`        | `commit_step`         |
| `exportSession`     | `export_session`      |
| `exportPortal`      | `export_portal`       |
| `importData`        | `import_data`         |
| `setModelValues`    | `set_model_values`    |
| `getModelState`     | `get_model_state`     |
| `evaluate`          | `evaluate`            |
| `recalculateModel`  | `recalculate_model`   |
| `restoreOrder`      | `restore_order`       |
| `synthesize`        | `synthesize`          |

В HTTP MCP инструмент `portal_update_item` принимает `targetId`, `expectedTimeUpdate` и изменяемые [поля карточки](../../docs/PORTAL-PUBLISH.md#карточка-элемента-библиотеки).
Для [переноса](../../docs/PORTAL-PUBLISH.md#расположение-и-политика-доступа) инструмент `portal_set_location` принимает `targetId`, `expectedTimeUpdate`, `expectedLocation` и `location`. Он возвращает `id`, новый путь `location` и прежнюю редакцию `time_update`.

## `applySchemaPatch`

[Пример пакетной правки](EXAMPLES.md#схема-batch-patch)

| Поле             | Смысл                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| `items`          | Массив патчей; у каждого обязателен `alias`                                                                  |
| `initial?`       | `alias` / `title` / `comment` — только если для patch создаётся новая сессия                                 |
| `mode?`          | `'atomic'` (default) — откат всей пачки при первой ошибке; `'best_effort'` — применяются корректные элементы |
| `commitMessage?` | После успешного patch фиксирует ревизию                                                                      |

У каждого элемента обязателен `alias`. Тип `cstType` определяется по префиксу. Если `id` не задан, агент сохраняет ID существующей конституенты или выделяет новый. Указывай только изменяемые [поля](../../docs/CONSTITUENTA.md#поля). Поставщики обрабатываются раньше потребителей.

**Результат:** `{ success, applied, failed, diagnostics, session, summary, revision? }`.

- `applied` — успешно применённые конституенты со `analysis`.
- `failed` — `{ draft, diagnostics }[]` (при `best_effort` или атомарном отказе).
- `summary` — компактный обзор сессии (см. ниже).
- `revision` — если был `commitMessage`.

Для крупных импортов с частичными ошибками формул предпочитай `mode: 'best_effort'`, затем правь оставшееся по `failed` / `listDiagnostics`.

## `getSessionState`

- `getSessionState()` / `getSessionState('summary')` → `SessionSummary`:
  - `sessionId`, `contractVersion`, `alias`, `title`, `comment`
  - `itemCount`, `modelItemCount`, `diagnosticsCount`
  - `items[]`: `{ id, alias, cstType, analysisSuccess }`
  - `diagnostics[]` (активные)
  - `lastRevision?`
- `getSessionState('full')` → полный `SessionState` (все конституенты с формулами, модель, ревизии). Для обзора агенту обычно хватает `summary`.

## `listDiagnostics`

```ts
tool.listDiagnostics();
tool.listDiagnostics({ kind: 'expression' });
tool.listDiagnostics({ kind: 'schema', constituentId: 3, severity: 'error' });
```

Фильтры: `kind?: 'expression' | 'schema' | 'model'`, `constituentId?`, `severity?: 'error' | 'warning'`. Фильтры передавай напрямую в `params` (stdio) или `arguments` (MCP). Stdio также принимает устаревший вложенный `filters`.

`schemaMissingConvention` и `schemaMissingTerm` имеют `severity: error`. В [отчёте](../rs-review/SKILL.md#отчёт) оцени влияние каждой диагностики на задачу.

Элемент диагностики (агентский вид): `kind`, `code`, `name`, `severity`, `alias?`, `expression`, `from`, `to`, `params?`, `stack?` (цепочка вызовов при ошибке внутри `F#`/`P#`). Ключ для поиска исправления — `name` ([DIAGNOSTICS.md](../../docs/DIAGNOSTICS.md)).

## `analyzeExpression`

```ts
tool.analyzeExpression({
  expression: 'Pr1(S1)',
  cstType: CstType.TERM,
  recordDiagnostics: false // default
});
```

**Вход:** `expression`, `cstType` (обязательны); `recordDiagnostics?` — писать ли диагностики в сессию (default `false`).

**Результат:** `{ success, type, valueClass, diagnostics }`. Не сохраняет конституенту. Для черновика формулы — до `applySchemaPatch`.

`type` — AST типизации; для чтения используй `labelType` из `@rsconcept/domain/rslang/labels` (`ℬ(X1×X1)`, `[X1] → ℬ(X1)`, `Logic`). `success: true` совместим с диагностикой `error` (например, `invalidPropertyUsage` при `valueClass: null`) — проверяй `diagnostics`.

## `previewStructure`

```ts
const preview = tool.previewStructure({ constituentId: 2 });
```

Числовой `constituentId` берётся из `getSessionState()` / `get_session_state`. В stdio и MCP поля `constituentId` и необязательное `sessionId` передаются на одном уровне. Если понятие связано со структурой другого понятия, открывается дерево исходного понятия, как в карточке Portal.

Успешный ответ содержит `success: true`, `nodes` и пустой массив `diagnostics`. Узел содержит `key`, путь типизации `path`, индекс родителя `parent` с нуля, текст типа `type`, формулу ЯРЭ `definition`, структурную ссылку `existing` и массив `definitionMatches`. У корня `parent` равен `null`, а `definition` содержит метку эффективной типизации, как в карточке.

- `existing` содержит `{ id, alias }` конституенты, которую Portal связывает с этим путём, или `null`. У корня это само понятие. Portal вычисляет связи при анализе схемы.
- `definitionMatches` содержит все совпадения по нормализованному формальному определению в виде `{ id, alias }`. Проверка равенств, выводимых из аксиом, остаётся задачей агента.
- При `success: false` массив `nodes` пуст. `diagnostics` содержит причину с кодом `INVALID_CONSTITUENT_ID`, `CONSTITUENT_NOT_FOUND` или `UNDEFINED_TYPIFICATION`.

Предпросмотр сохраняет состояние схемы, модели и ревизий. Для записи выбранного производного понятия используется `applySchemaPatch`.

## `evaluate`

Укажи числовой `constituentId` из состояния сессии либо оба поля `expression` и `cstType`. Смешанный или неполный ввод даёт `INVALID_EVALUATE_ARGUMENTS`.

Для `S#` запрос по ID читает значение из модели без вычисления области определения. Для вычисления самой области передай её формулу как `expression` с `cstType: "term"`. Для множества по умолчанию возвращается `[]` со статусом `EMPTY`. Явное задание проверяй по наличию записи в `getModelState().items`.

Результат — `{ success, value, status, statusName, iterations, cacheHits, diagnostics }`. `statusName` содержит имя статуса из таблицы. Даже при `success: true` проверь статус, значение и исходные данные. Ложная аксиома может быть успешно вычислена.

`status` — статус вычисления КМ, **числовой** код `EvalStatus` (`@rsconcept/domain`); смысл — [DOMAIN.md](../../docs/DOMAIN.md):

| Код | Имя             | Смысл                                   |
| --: | --------------- | --------------------------------------- |
| `1` | `NO_EVAL`       | не вычисляется (`X#`, `C#`, `F#`, `P#`) |
| `2` | `NOT_PROCESSED` | вычисление не запускалось               |
| `3` | `INVALID_DATA`  | неверная интерпретация                  |
| `4` | `EVAL_FAIL`     | ошибка вычисления                       |
| `5` | `AXIOM_FALSE`   | аксиома ложна                           |
| `6` | `EMPTY`         | результат пуст                          |
| `7` | `HAS_DATA`      | вычислено, непусто                      |

Scratch-выражение: `cstType` задаёт ожидаемую ступень (`term` — множество / число, `axiom` — логическое). Ссылки на `D#` / `A#` / `T#` внутри scratch допустимы — их значения (и зависимости через `F#` / `P#`) вычисляются перед оценкой.

## `setModelValues` / `getModelState` / `recalculateModel`

```ts
await tool.setModelValues({
  set: [{ target: 1, value: { 0: 'a', 1: 'b' } }],
  clear: [3]
});
```

- `set[]`: `{ target, value, type? }` — `target` = id конституенты; `type` обычно не нужен.
- `clear[]`: id для сброса значений.
- Метод **async**. После изменения данных пересчитываются диагностики модели.
- Значения `S#` приводятся к канонической форме (сортировка, без дубликатов) — порядок элементов во входе не важен; в `getModelState` хранится уже нормализованное значение.
- `getModelState()` → `{ items: [{ id, type, value }] }`.
- `recalculateModel()` → `{ items: [{ id, alias, value, status, statusName }] }`. Коды и имена приведены в [таблице статусов](#evaluate).

Формы `value` для `X#` / `S#` — [MODEL-TESTING.md](../../docs/MODEL-TESTING.md).

## `restoreOrder`

Упорядочивает конституенты сессии одним проходом Kahn:

- формальные зависимости — жёстко (поставщик раньше зависимого);
- семантические дети — сразу после родителя, если уже готовы;
- иначе — стабильно относительно приоритета типов/ядра.

```ts
const { orderedAliases } = tool.restoreOrder();
// → { orderedIds: number[], orderedAliases: string[] }
```

## `synthesize`

`synthesize` встраивает конституенты источника в приёмник. До вызова убедись, что обе стороны каждого отождествления уже существуют в своих схемах. [Пример с двумя сессиями](EXAMPLES.md#встраивание-схемы-синтез).

| Поле              | Смысл                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `sourceSessionId` | Сессия-источник (не должна совпадать с receiver)                                              |
| `items?`          | Алиасы конституент источника; пусто / omit — все                                              |
| `substitutions?`  | Таблица отождествлений по алиасам: в каждой строке один алиас источника и один алиас receiver |
| `commitMessage?`  | Ревизия после успеха                                                                          |

Алиасы импорта перенумеровываются при непустом receiver (`X1` → `X2`, …). Формулы и текстовые ссылки обновляются. Результат: `summary`, `idMap`, `aliasMapping`, `deletedIds`, `insertedIds`, и опционально `revision` (если был `commitMessage`). Также `success` / `failed` — как у `applySchemaPatch` (режим best-effort после встраивания).

## `importData` / `exportSession` / `exportPortal`

### `importData(payload, kind?)`

Импорт возвращает `SessionHandle` и делает сессию текущей. Укажи `'session'` для экспорта rstool, `'portal-details'` для ответа `GET /api/rsforms/:id/details` или `GET /api/agents/rsforms/:id/details`, `'portal-schema'` для файла КС Load from JSON. По умолчанию используется `'auto'`. Для пустой КС формат нужно указать явно. [Загрузка значений модели](../../docs/PORTAL-MODELS.md).

### `exportSession()`

JSON-строка сессии для последующего `importData(..., 'session')`.

### `exportPortal({ kind, format? })`

- `kind`: `'schema'` | `'model'`
- `format?`: `'json'` (default, строка) | `'object'`
- Для загрузки в Portal UI: обычно `exportPortal({ kind: 'schema' })`.
- Поля `crucial`, `term_forms`, `typification_manual`, `value_is_property` и `attribution` берутся из сессии. Импорт Portal JSON их сохраняет; `applySchemaPatch` без этих полей их не стирает.

## `commitStep` / сессии

- `commitStep(message?)` → `{ revisionId, at, message? }`.
- `ensureSession` / `createSession` принимают optional `initial`: `alias`, `title`, `comment` (и прочие поля `SessionState` в library).
- `SessionHandle`: `{ sessionId, contractVersion }`.

## Протокол stdio

По одному JSON-запросу и ответу на строку. Каталог хранения задаёт `RSTOOL_PERSISTENCE_DIR`. [Пример от создания КС до вычисления](EXAMPLES.md#stdio-плоские-params) · [Запуск и протокол](../../README.md#stdio-protocol)

## Help map: ошибка → документ

| Ситуация                                           | Куда                                                    |
| -------------------------------------------------- | ------------------------------------------------------- |
| Код / `name` диагностики                           | [DIAGNOSTICS.md](../../docs/DIAGNOSTICS.md)             |
| Синтаксис операторов, `D{}`/`I{}`/`R{}`, `F#`/`P#` | [SYNTAX.md](../../docs/SYNTAX.md)                       |
| Объяснить формулу / конструкцию человеку           | [CONSTRUCTIONS.md](../../docs/CONSTRUCTIONS.md)         |
| Ступени, `AnalysisResult.type`                     | [TYPIFICATION.md](../../docs/TYPIFICATION.md)           |
| `X#` vs `C#` vs `Z`, переносимость                 | [BASE-SELECTION.md](../../docs/BASE-SELECTION.md)       |
| Проектирование, `F#` vs пары, ревью                | [CONCEPTUAL-SCHEMA.md](../../docs/CONCEPTUAL-SCHEMA.md) |
| Поля и валидация конституенты                      | [CONSTITUENTA.md](../../docs/CONSTITUENTA.md)           |
| Формы значений КМ, тесты                           | [MODEL-TESTING.md](../../docs/MODEL-TESTING.md)         |
| Ссылка Portal, REST, curl                          | [PORTAL-READ.md](../../docs/PORTAL-READ.md)             |
| Термины, статусы, «не путать»                      | [DOMAIN.md](../../docs/DOMAIN.md)                       |
| Бриф, сценарии, `check-brief`                      | [BRIEF.md](../../docs/BRIEF.md)                         |
| Метод: этапы и гейты                               | [METHOD.md](../../docs/METHOD.md)                       |
| Этапы работы, маршрут                              | [../rstool/SKILL.md](../rstool/SKILL.md)                |
| Сниппеты и антипаттерны                            | [EXAMPLES.md](EXAMPLES.md)                              |

Исходники кодов ошибок ЯРЭ: `@rsconcept/domain` (`RSErrorCode`, `error.ts`). Не дублируй грамматику в skill — правь domain и при необходимости этот help map.

## HTTP API rstool

`GET /v1/contract` доступен без токена. Он возвращает `apiVersion: 1`, версию базового контракта, JSON Schema оболочек и соответствие имён операций stdio и MCP. Параметры отдельных операций описаны выше в этом справочнике.

Для `POST /v1/rpc` отправь `Content-Type: application/json` и `Authorization: Bearer …`. Оболочка содержит `id`, `method` и плоские `params`. Состояние выбирает поле `state`:

| Режим | Поле | Срок жизни |
| --- | --- | --- |
| Разовое выполнение | Без `state` или `state.session` с экспортом `exportSession()` в виде строки или объекта | Новый агент на каждый запрос. Для продолжения передавай экспорт из предыдущего ответа |
| Сессия проекта | `state.sessionId` | Только на программном хосте с настроенным `resolveProjectAgent`. Хост разрешает ID в области подтверждённых пользователя и проекта |

Идентификатор серверной сессии передавай в `state.sessionId`. `params.sessionId` допустим только у `setCurrentSession`, который не работает с `state.sessionId`. `returnSession: true` добавляет в успешный ответ строку `session`, если у операции есть доступная сессия. CLI поддерживает разовые запросы. Сохранённые сессии MCP обслуживает собственный хост.

Ошибки диспетчера, в том числе `NO_CURRENT_SESSION` и `METHOD_NOT_FOUND`, приходят с HTTP `200` и `ok: false`. Проверяй `ok` и `error.code`. Ошибки аутентификации, запроса и лимитов имеют отдельный HTTP-статус. По умолчанию предел запроса — 1 МиБ, ответа RPC — 4 МиБ, ожидание проверки токена — 5 секунд (`503 AUTH_TIMEOUT`). При `413 RESPONSE_TOO_LARGE` сервер возвращает `id: null`, если исходный ID выходит за лимит. Операция могла уже изменить сохранённую сессию. Сначала прочитай состояние, затем реши, нужен ли повтор. [Настройка CLI и пример Python](../../README.md#start-the-rstool-rpc-service)

## Portal через HTTP MCP

Инструменты Portal появляются в каталоге Streamable HTTP MCP при включённой интеграции. Проверь `list_methods` и применяй маршрут из [rs-portal](../rs-portal/SKILL.md). Настройку проекта, OAuth и совместимость версий описывает [документация MCP-хоста](https://github.com/IRBorisov/ConceptPortal/blob/main/rsconcept/rstool-mcp/PORTAL.md).

<a name="управление-сохранёнными-сессиями-http"></a>

## Управление сохранёнными сессиями HTTP MCP

`get_session_storage_config` показывает лимиты и занятые места аккаунта. Квота общая для личных и проектных рабочих пространств. `list_stored_sessions` и удаление доступны в пределах текущего проекта или личной области. Просмотр списка не продлевает TTL.

- При `SESSION_LIMIT_REACHED` переиспользуй подходящую сессию или освободи место по правилам ниже. Смена рабочего пространства не увеличивает квоту. Если безопасно удалить нечего, сообщи о занятой квоте.
- При `SESSION_EXPIRED` явно создай новую сессию или импортируй сохранённую. Не подменяй истёкшую модель пустой.

### Очистка временных сессий

Агент сам ведёт учёт и освобождает временные сессии без запроса подтверждения. При создании или импорте запиши рабочее пространство, ID и назначение. Удаляй только сессии своей завершённой задачи. Возраст, размер и пустое имя не доказывают, что сессия больше не нужна.

1. Сохрани бриф и внешние материалы. Отложи очистку, если сессия нужна для продолжения или синтеза либо в рабочем пространстве есть нужная незавершённая публикация любой задачи. Удаление делает недействительными все подготовленные в этом пространстве сводки публикаций.
2. До экспорта при необходимости верни прежнюю текущую сессию, если она доступна и смена не мешает другому клиенту. По свежему списку сверь рабочее пространство, `sessionId`, `sessionRef` и `callerWorkspace=true`. Один ID может встречаться в разных пространствах.
3. От экспорта до удаления удерживай одно эксклюзивное подключение с тем же `Mcp-Session-Id` к пространству цели. Исключи параллельные и ожидающие вызовы модели. Если клиент разрывает соединение между вызовами, отложи очистку. После разрыва, перезапуска или `404` начни проверку заново.
4. Вызови `export_session` с явным `sessionId`. После экспорта получи `revision` из списка и сохрани рядом с полным экспортом. Проверь экспорт локально чтением или пробным импортом. До удаления не обращайся к модели и не меняй текущую сессию. Даже чтение меняет ревизию активности.
5. Непосредственно перед удалением перечитай список. При совпадении ревизий передай в `delete_stored_session` точный `sessionRef`, сохранённую `revision` как `expectedRevision` и `confirm=true`. Для своей текущей сессии добавь `allowCurrent=true`. Создавать пустую замену не нужно.
6. При расхождении ревизий, `SESSION_CHANGED` или `SESSION_BUSY` заново проверь, что работа завершена, и повтори экспорт и сверку. При предупреждении, таймауте или потере ответа сначала проверь список и квоту. Не удаляй другую сессию взамен.
7. После удаления сверь список, квоту, `workspacePublicationsInvalidated` и предупреждения. Ревизия защищает только выбранную сессию. Другая публикация могла появиться после проверки. Заново подготовь и согласуй затронутые сводки. Объекты Portal сохраняются, результат публикации проверяй отдельно.

В библиотеке и stdio этих инструментов нет. После сохранения заверши временный процесс. Файлы пользовательского `persistenceDir` автоматически не удаляй. [Контракт хранения](https://github.com/IRBorisov/ConceptPortal/blob/main/rsconcept/rstool-mcp/HTTP.md#agent-self-service-for-account-storage).

## Ограничения HTTP MCP

Лимиты дочерних процессов MCP смотри в `get_session_storage_config` (`limits.maxSessionBytes`, `computation`). Для [HTTP RPC](#http-api-rstool) действуют отдельные ограничения.

- `COMPUTE_CAPACITY_REACHED` — вычисление не началось, очереди нет.
- `COMPUTE_TIMEOUT`, `COMPUTE_CANCELLED`, `COMPUTE_RESOURCE_LIMIT`, `SESSION_TOO_LARGE`, `COMPUTE_RESULT_TOO_LARGE` — результат не сохранён. Сократи ввод или раздели задачу. Не повторяй тот же вызов автоматически.
- При потере ответа перечитай состояние. Запись могла завершиться до обрыва.
- Старая модель с `overSizeLimit=true` видна в списке, но недоступна для чтения инструментами. Для полного экспорта нужен администратор. До проверки экспорта сохрани сессию.
