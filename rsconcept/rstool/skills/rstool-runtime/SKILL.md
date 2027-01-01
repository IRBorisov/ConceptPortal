---
name: rstool-runtime
description: Запуск rstool, работа с сессиями, формулами и моделями через библиотеку, stdio, HTTP или MCP.
---

# Запуск rstool

[Контракт](REFERENCE.md) · [Примеры](EXAMPLES.md) · [Portal](../rs-portal/SKILL.md)

## Выбор интерфейса

- Библиотека — `RSToolAgent` из `@rsconcept/rstool`. В workspace собери `@rsconcept/domain`. Для разового скрипта вне пакета используй `.mts`, абсолютный импорт `file:///<workspace>/rsconcept/rstool/src/index.ts` и `pnpm --filter @rsconcept/rstool exec tsx <abs>/task.mts`. На Windows сохраняй текст в UTF-8.
- В stdio используй `createSession`, в MCP — `create_session`. [Имена методов](REFERENCE.md#library--stdio--mcp) сверяй с каталогом и версией контракта. Передавай параметры и `sessionId` на одном уровне. В [HTTP RPC](REFERENCE.md#http-api-rstool) состояние задаёт `state.session` или `state.sessionId`.
- Для новой работы вызови `ensureSession` или `createSession`, для загрузки КС или сессии — [importData](REFERENCE.md#importdatapayload-kind). Сессия не создаёт объект Portal.

Для правки карточки на портале используй [portal_update_item](../rs-portal/SKILL.md#правка-карточки-кс-осс-или-модели) без сессии.
Для переноса в другую папку используй [portal_set_location](../rs-portal/SKILL.md#перенос-в-другую-папку).

## Работа с сессией

1. Бери ID из `getSessionState()`. Проверяй формулы через `analyzeExpression`. Применяй `applySchemaPatch({ items })` атомарно. После `best_effort` разбери `failed`, после синтеза сверь `aliasMapping`.
2. Дожидайся каждой записи. В [setModelValues](../../docs/MODEL-TESTING.md) передай объект меток для `X#` и `C#`, значения по типизации для `S#`.
3. В [evaluate](REFERENCE.md#evaluate) укажи `constituentId` либо `expression` и `cstType`. Сверь `success`, `statusName`, значение и диагностики. При пустом результате проверь `getModelState`. Для `S#` запрос по ID возвращает значение структуры в модели.
4. Сохраняй `exportSession()`, для Portal используй `exportPortal`. Один процесс на `persistenceDir`.

## Ошибки и очистка

При потере ответа перечитай состояние. При [лимитах HTTP MCP](REFERENCE.md#ограничения-http-mcp) проверь `get_session_storage_config` и сократи ввод.

После проверки экспорта освободи только свои временные сессии [по протоколу HTTP MCP](REFERENCE.md#управление-сохранёнными-сессиями-http-mcp). При незавершённой публикации отложи очистку. Удаление затрагивает все подготовленные публикации этого рабочего пространства.
