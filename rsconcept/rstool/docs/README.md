# Документация rstool

Краткая справка для агентов.

Начни с [маршрутизатора rstool](../skills/rstool/SKILL.md), чтобы выбрать сценарий, этап и нужную инструкцию.

## Какой файл читать

- [Метод концептуализации](METHOD.md) — от постановки задачи до проверки схемы.
- [REQUIREMENTS.md](REQUIREMENTS.md) — как превращать требования к ПО и запросы на изменение в бриф: расчистка пунктов ТЗ, различения, инварианты, типичные решения ядра.
- [BRIEF.md](BRIEF.md) — бриф схемы: поля, сценарии подписями, проверка `check-brief`. JSON-схема — [brief.schema.json](brief.schema.json).
- [DOMAIN.md](DOMAIN.md) — термины Portal: конституента, неопределяемые и производные понятия, ядро/тело КС, интерпретация, синтез / встраивание, ОСС.
- [CONCEPTUAL-SCHEMA.md](CONCEPTUAL-SCHEMA.md) — проектирование и ревью концептуальных схем (в т.ч. терм-функция вместо множества пар, (не)пустота через `∅`).
- [CONSTITUENTA.md](CONSTITUENTA.md) — структура и правила конституент.
- [BASE-SELECTION.md](BASE-SELECTION.md) — выбор основания: `X#`, `C#` или `Z`.
- [SYNTAX.md](SYNTAX.md) — синтаксис ЯРЭ: операторы, генераторы `D{}`/`I{}`/`R{}`, кванторы, `F#`/`P#`.
- [CONSTRUCTIONS.md](CONSTRUCTIONS.md) — объяснение формул и конструкций человеку (карточки, разбор снаружи внутрь).
- [TYPIFICATION.md](TYPIFICATION.md) — типизация (`AnalysisResult.type`, `valueClass`).
- [MODEL-TESTING.md](MODEL-TESTING.md) — проверка семантики определений на маленьких концептуальных моделях.
- [DIAGNOSTICS.md](DIAGNOSTICS.md) — диагностики анализа и способы исправления ошибок.
- [PORTAL-API.md](PORTAL-API.md) — карта REST Portal. [Чтение и доступ](PORTAL-READ.md) · [Публикация и квитанции](PORTAL-PUBLISH.md) · [Модели](PORTAL-MODELS.md) · [ОСС](PORTAL-OSS.md)

[Контракт библиотеки, stdio, HTTP RPC и MCP](../skills/rstool-runtime/REFERENCE.md) · [Примеры вызовов](../skills/rstool-runtime/EXAMPLES.md)
