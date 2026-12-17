---
name: rstool-runtime
description: Запуск rstool, работа с сессиями, формулами и моделями через библиотеку, stdio, HTTP или MCP.
---

# Запуск rstool

[Контракт](REFERENCE.md) · [Примеры](EXAMPLES.md) · [Portal](../rs-portal/SKILL.md)

## Выбор интерфейса

- Библиотека — `RSToolAgent` из `@rsconcept/rstool`. В workspace собери `@rsconcept/domain`. Для разового скрипта вне пакета используй `.mts`, абсолютный импорт `file:///<workspace>/rsconcept/rstool/src/index.ts` и `pnpm --filter @rsconcept/rstool exec tsx <abs>/task.mts`. На Windows сохраняй текст в UTF-8.
- В stdio и MCP имена методов записываются в `snake_case`, параметры и `sessionId` передаются на одном уровне. Для [HTTP RPC](REFERENCE.md#http-api-rstool) передай `state.session` или доступный `state.sessionId`. Проверяй каталог инструментов и версию контракта.
- Загрузи данные через `importData(payload)` с автоопределением формата. Для новой работы вызови `ensureSession` или `createSession`. Сессия rstool не создаёт объект Portal.

## Работа с сессией

1. Возьми ID из `getSessionState('full')`. Проверь формулу через `analyzeExpression`. Применяй `applySchemaPatch({ items })` атомарно. После `best_effort` разбери все `failed`. При синтезе проверь `aliasMapping`.
2. Дожидайся каждой записи. В `setModelValues` передавай для `X#` и `C#` объект меток, для `S#` — значения по типизации. [Формат модели](../../docs/MODEL-TESTING.md).
3. В `evaluate` укажи `constituentId` либо `expression` и `cstType`. Сверь `success`, `status`, значение и `listDiagnostics`. Ложность аксиомы отличается от сбоя вычисления. Для пустого результата проверь `getModelState`.
4. Между запусками сохраняй `exportSession()`, для Portal используй `exportPortal`. При `persistenceDir` используй один процесс на каталог.

## Ошибки и очистка

После потери ответа сначала проверь состояние. При [лимитах HTTP](REFERENCE.md#ограничения-http-хоста) проверь `get_session_storage_config`, сократи вычисление или модель. Не повторяй неизменённый ввод.

После завершения проверь экспорт и освободи только собственные временные сессии по [протоколу HTTP](REFERENCE.md#управление-сохранёнными-сессиями-http). Удаление отменяет подготовленные публикации рабочего пространства. При незавершённой публикации отложи очистку. Сохраняй чужие сессии и сессии неизвестного назначения.
