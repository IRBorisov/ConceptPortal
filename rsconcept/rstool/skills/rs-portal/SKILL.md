---
name: rs-portal
description: Прочитать, создать или обновить КС, модель или ОСС в ConceptPortal.
---

# Portal

## Подключение через OAuth

Проверь каталог MCP и `portal_connection_status`. Для входа используй OAuth клиента по адресу рабочего пространства `https://mcp.acconcept.ru/mcp/<workspace>`. При `401` или `reauthorize_mcp` повтори авторизацию. Если хост возвращает `connectionPage`, передай ссылку пользователю. Не извлекай ключи и не запрашивай cookie.

По умолчанию клиент запрашивает только чтение. Для записи проверь, что [политика регистрации](https://github.com/IRBorisov/ConceptPortal/blob/main/rsconcept/rstool-mcp/PORTAL.md#enable-write-access-for-an-existing-profile) разрешает `read` и `write`. При авторизации явно запроси `scope=portal.read portal.write`. Для расширения прав нужна новая авторизация.

Если чтение объекта требует авторизации, проверь `portal_preflight` с нужной операцией, `audience: protected`, типом и ID. Для записи проверь выданную область `portal.write` и права на объект. Если инструмента нет, проверь возможность отдельно авторизованного [REST-доступа](../../docs/PORTAL-READ.md).

## Чтение

- Возьми тип и ID из UI-ссылки. Для публичной КС используй `portal_get_details` с `audience: public` или `GET https://api.portal.acconcept.ru/api/rsforms/:id/details` без параметров UI. Для поиска — `portal_search_library`. Метаданные и права доступны по `/api/agents/library/:id/access`.
- Сохрани ответ и редакцию рядом с брифом. Для [КС](../../docs/PORTAL-READ.md#как-перенести-кс-в-rstool) вызови `importData(payload, 'portal-details')`, проверь `listDiagnostics()` и сохрани исходную сессию через `exportSession()`.
- Для [модели](../../docs/PORTAL-MODELS.md) отдельно задай значения. Для [ОСС](../../docs/PORTAL-OSS.md) используй операции с графом.

## Релятивизация

Сверь [правила преобразования](../rs-synthesis/SKILL.md#релятивизация) и [маршрут Portal](../../docs/PORTAL-OSS.md#сессионные-маршруты). Укажи имя контекста, язык и `source_time_update`. При `409` перечитай исходную КС и проверь параметры. После создания сверь результат, после пересчёта ОСС — также сохранность ручных правок.

## Создание

Перед [записью](../../docs/PORTAL-PUBLISH.md) согласуй название, шифр, путь, видимость и источник. Папку задаёт `location`. Не перемещай существующий объект без просьбы. Для создания из сессии используй `portal_create_schema_from_session`, для пустой КС — `portal_create_schema`. Сохрани `requestId` (REST — `Idempotency-Key`). При потере ответа проверь `portal_get_creation_status` с тем же ID до повторной записи.

## Правка карточки КС, ОСС или модели

1. Через `portal_preflight` с `operation: read`, `audience: protected`, `kind` и `targetId` проверь ID, владельца, `visible`, `read_only` и права. Для правки комментария прочитай его через `portal_get_details`.
2. Вызови `portal_update_item` с `targetId`, точным `expectedTimeUpdate` из `time_update` и только согласованными полями. Для `alias`, `title`, `description` требуется `can_write`, для `owner`, `visible`, `read_only` — `can_manage`. Снятие блокировки требует отдельного разрешённого шага.
3. Уточни ID учётной записи при неоднозначности. Смена владельца ОСС и её блокировки затрагивает собственные КС в той же папке. Видимость меняется только у выбранного объекта. При 409 или потере ответа перечитай состояние. Не повторяй запись автоматически. [Подробности](../../docs/PORTAL-PUBLISH.md#карточка-элемента-библиотеки).

## Перенос в другую папку

1. Для КС, ОСС или модели вызови `portal_preflight` с `operation: read`, `audience: protected`, `kind` и `targetId`. Проверь `target.can_manage`, владельца и путь. В `/L` переносит только staff. С ОСС переместятся КС её операций из той же папки с тем же владельцем.
2. По просьбе пользователя вызови `portal_set_location`. Передай ID, точные `target.location` и `target.time_update` в `expectedLocation` и `expectedTimeUpdate`, согласованный путь в `location`. [Пример](../rstool-runtime/EXAMPLES.md#перенос-через-mcp)
3. Сверь новый путь. Перенос сохраняет редакцию и политику доступа. При конфликте или потере ответа перечитай состояние перед повторной записью.

## Замена существующей КС

1. Проведи ревью. Покажи ограничения и получи согласие на частичный результат, если он нужен. Для одной правки описания используй `portal_get_description` и `portal_update_description` с `expectedTimeUpdate`.
2. Для полной замены вызови `portal_prepare_publication` с `targetId`. Покажи цель, редакцию, источник, изменения метаданных и обозначений. Дождись явного согласия на сводку.
3. В том же рабочем пространстве вызови `portal_apply_publication` с `publicationId` и `digest`. При изменении источника, подключения, цели или истечении срока повтори подготовку и согласование.
4. При потере ответа проверь `portal_get_publication_status`. Сверь `verified` и перечитай объект. После любой записи проверь содержимое, редакцию, путь и доступ, дай ссылку. При конфликте перечитай данные, при `429` соблюдай `Retry-After`.
