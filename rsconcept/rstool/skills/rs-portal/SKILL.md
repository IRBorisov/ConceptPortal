---
name: rs-portal
description: Прочитать, создать или обновить КС, модель или ОСС в ConceptPortal.
---

# Portal

## Подключение через OAuth

Проверь каталог MCP и `portal_connection_status`. Для входа используй OAuth клиента по адресу рабочего пространства `https://mcp.acconcept.ru/mcp/<workspace>`. При `401` или `reauthorize_mcp` повтори авторизацию. Если хост возвращает `connectionPage`, передай ссылку пользователю. Не извлекай ключи и не запрашивай cookie.

Для закрытого объекта проверь `portal_preflight` с нужной операцией, `audience: protected`, типом и ID. Для записи проверь права на объект и область `portal.write`. Если инструмента нет, проверь возможность отдельно авторизованного [REST-доступа](../../docs/PORTAL-READ.md).

## Чтение

- Возьми тип и ID из UI-ссылки. Для публичной КС используй `portal_get_details` с `audience: public` или `GET https://api.portal.acconcept.ru/api/rsforms/:id/details` без параметров UI. Для поиска — `portal_search_library`. Метаданные и права доступны по `/api/agents/library/:id/access`.
- Сохрани полный ответ и редакцию в папке задачи. Импортируй через `importData(payload)`, проверь `listDiagnostics()` и сохрани `exportSession()` как исходную сессию. Бриф храни рядом.
- Для [моделей](../../docs/PORTAL-MODELS.md) и [ОСС](../../docs/PORTAL-OSS.md) используй соответствующие маршруты. При релятивизации уточни контекст, исключения и вид результата.

## Создание

Перед [записью](../../docs/PORTAL-PUBLISH.md) согласуй название, шифр, путь, видимость и источник. Папку задаёт `location`. Не перемещай существующий объект без просьбы. Для создания из сессии используй `portal_create_schema_from_session`, для пустой КС — `portal_create_schema`. Сохрани `requestId` (REST — `Idempotency-Key`). При потере ответа проверь `portal_get_creation_status` с тем же ID до повторной записи.

## Замена существующей КС

1. Проведи ревью. Покажи ограничения и получи согласие на частичный результат, если он нужен. Для одной правки описания используй `portal_get_description` и `portal_update_description` с `expectedTimeUpdate`.
2. Для полной замены вызови `portal_prepare_publication` с `targetId`. Покажи цель, редакцию, источник, изменения метаданных и обозначений. Дождись явного согласия на сводку.
3. В том же рабочем пространстве вызови `portal_apply_publication` с `publicationId` и `digest`. При изменении источника, подключения, цели или истечении срока повтори подготовку и согласование.
4. При потере ответа проверь `portal_get_publication_status`. Сверь `verified` и перечитай объект. После любой записи проверь содержимое, редакцию, путь и доступ, дай ссылку. При конфликте перечитай данные, при `429` соблюдай `Retry-After`.
