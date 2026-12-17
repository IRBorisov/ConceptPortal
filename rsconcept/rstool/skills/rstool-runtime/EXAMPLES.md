# ЯРЭ и rstool — примеры

Короткие фрагменты для агентов. Запуск и правила — [SKILL.md](SKILL.md); этапы работы — [../rstool/SKILL.md](../rstool/SKILL.md). Контракт — [REFERENCE.md](REFERENCE.md).

## Индекс runnable `examples/`

Полные сценарии пакета:

| Тема                                                              | Паттерн                              | Смотри                                            |
| ----------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------- |
| [`sample/`](../../examples/sample/)                               | Минимальная КС + КМ                  | `X1`, `C1`, `S1`, `D1`, `A1`                      |
| [`kinship/`](../../examples/kinship/)                             | Предметная схема, модель, CLI        | отношения на `X1`, правки интерпретации           |
| [`chocolate-nim/`](../../examples/chocolate-nim/)                 | Математика на `Z` без `X#`           | [BASE-SELECTION.md](../../docs/BASE-SELECTION.md) |
| [`movd/`](../../examples/movd/)                                   | Сложные `S#`, мультипроекции, `Fi`   | фильтры и проекции                                |
| [`expression-bank/`](../../examples/expression-bank/)             | Шаблоны на радикалах `R#`            | [SYNTAX.md](../../docs/SYNTAX.md) «Радикалы»      |
| [`template-apply/`](../../examples/template-apply/)               | Подстановка `R#` → предметные домены | применение шаблонов                               |
| [`subordination/`](../../examples/subordination/)                 | Метод по этапам, бриф, антипримеры   | [METHOD.md](../../docs/METHOD.md)                 |
| [`kinship-subordination/`](../../examples/kinship-subordination/) | Синтез микротеорий                   | [rs-synthesis](../rs-synthesis/SKILL.md)          |

Запуск и структура папок — [examples/README.md](../../examples/README.md).

## Последовательные правки модели

```ts
const session = tool.ensureSession();
await tool.setModelValues({ set: [{ target: 1, value: { 0: 'объект' } }] }, session.sessionId);
tool.applySchemaPatch({ items: [{ alias: 'X2', convention: 'Новый вид объектов' }] }, session.sessionId);
```

Не объединяй записи в одну сессию через `Promise.all` при прямом вызове библиотеки. Незавершённая правка модели изолирована; если сессия изменилась, она завершится конфликтом вместо перезаписи новой правки. При конфликте сначала перечитай сессию. Stdio и MCP ставят вызовы в очередь по умолчанию.

## Схема: batch patch

```ts
import { CstType, RSToolAgent } from '@rsconcept/rstool';

const tool = new RSToolAgent();

const result = tool.applySchemaPatch({
  initial: { title: 'Example' },
  commitMessage: 'initial',
  items: [{ alias: 'X1' }, { alias: 'S1', definitionFormal: 'ℬ(X1×X1)' }, { alias: 'D1', definitionFormal: 'Pr1(S1)' }]
});

console.log(result.summary.itemCount, result.success);
```

## Терм-функция вместо множества пар

Правила — [CONCEPTUAL-SCHEMA.md](../../docs/CONCEPTUAL-SCHEMA.md), раздел «Терм-функция вместо множества пар».

### Было: граф и чтение через фильтр

```ts
tool.applySchemaPatch({
  items: [
    { alias: 'X1', convention: 'узлы' },
    { alias: 'S1', definitionFormal: 'ℬ(X1×X1)', convention: 'ориентированные рёбра' },
    {
      alias: 'D1',
      term: 'узел и его исходящие рёбра',
      definitionFormal: 'I{(ξ,σ) | ξ:∈X1; σ:=Pr2(Fi1[{ξ}](S1))}'
    },
    {
      alias: 'D2',
      term: 'узел и число исходящих рёбер',
      definitionFormal: 'I{(ξ,n) | α:∈D1; ξ:=pr1(α); n:=card(pr2(α))}'
    },
    {
      alias: 'A1',
      term: 'функциональность графика D1',
      definitionFormal: '∀d1,d2∈D1 (pr1(d1)=pr1(d2) ⇒ pr2(d1)=pr2(d2))'
    }
  ]
});
```

Потребитель «степени» вынужден тащить пары и аксиому однозначности.

### Стало: терм-функции и вызовы

```ts
tool.applySchemaPatch({
  items: [
    { alias: 'X1', convention: 'узлы' },
    { alias: 'S1', definitionFormal: 'ℬ(X1×X1)', convention: 'ориентированные рёбра' },
    {
      alias: 'F1',
      term: 'исходящие соседи',
      definitionFormal: '[ξ∈X1] Pr2(Fi1[{ξ}](S1))'
    },
    {
      alias: 'F2',
      term: 'исходящая степень',
      definitionFormal: '[ξ∈X1] card(F1[ξ])'
    },
    {
      alias: 'D3',
      term: 'стоки',
      definitionFormal: 'D{ξ∈X1 | F2[ξ]=0}'
    }
  ]
});
```

`A1` не нужна: однозначность уже в `F1`/`F2`. Множество пар не вводится, пока оно само не станет предметом утверждения.

### Когда пары уместны

Многозначная связь «документ — автор» — отношение; `F1` даёт **множество** авторов, а `D1` — отношение на документах:

```ts
tool.applySchemaPatch({
  items: [
    { alias: 'X1', convention: 'документы' },
    { alias: 'X2', convention: 'лица' },
    { alias: 'S1', definitionFormal: 'ℬ(X1×X2)', convention: 'авторство' },
    {
      alias: 'F1',
      term: 'авторы документа',
      definitionFormal: '[δ∈X1] Pr2(Fi1[{δ}](S1))'
    },
    {
      alias: 'D1',
      term: 'соавторские пары документов',
      definitionFormal: 'D{(a,b)∈X1×X1 | a≠b & F1[a]∩F1[b]≠∅}'
    }
  ]
});
```

## `D{}` / `I{}` / `R{}` — когда что

Синтаксис — [SYNTAX.md](../../docs/SYNTAX.md).

| Генератор                    | Когда                                      | Пример                                                                                     |
| ---------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `D{ξ∈A \| P(ξ)}`             | Отбор по условию без пошагового построения | `D{ξ∈X1 \| F2[ξ]=0}`                                                                       |
| `I{… \| блоки;}`             | Нужны промежуточные присваивания / сборка  | `I{(ξ,n) \| α:∈D1; ξ:=pr1(α); n:=card(pr2(α))}` — лучше заменить на `F#`, если это функция |
| `R{x:=base \| cond \| next}` | Рекурсивное наращивание                    | обход / итерация по правилу                                                                |

Антипаттерн: `I{(ξ,σ) \| ξ:∈A; σ:=E(ξ)}` для однозначного `E` → пиши `F ::= [ξ∈A] E(ξ)`.

## Конвенция: плохо / хорошо

У `X#` / `C#` / `S#` конвенция обязательна по смыслу (иначе `schemaMissingConvention`).

| Плохо                                         | Хорошо                                                            |
| --------------------------------------------- | ----------------------------------------------------------------- |
| `convention: 'X1'`                            | `convention: 'сотрудники организации'`                            |
| `convention: 'отношение'`                     | `convention: 'ориентированные рёбра: пара (начало, конец)'`       |
| пустая / копия термина без предметного смысла | кто элементы, как читать компоненты кортежа, какой порядок в паре |

Конвенция — предметный язык; она не заменяет формулу и не проверяется ЯРЭ.

## Неразмерное семейство и его потребители

Для разбиения множества `v` проверь покрытие, непустоту и попарное непересечение классов `p`.

```text
P1 ::= [v∈ℬ(X1), p∈ℬℬ(X1)] red(p) = v & (∀a∈p (a ≠ ∅ & (∀b∈p (a ≠ b ⇒ a ∩ b = ∅))))
F1 ::= [v∈ℬ(X1)] D{p∈ℬℬ(v) | P1[v,p]}
```

Для проверки кандидата достаточно `P1[v,p]`. Вводи `F1`, только если нужно само семейство. Оно неразмерно, поэтому отдельно проверь диагностики формул, требующих его перебора.

Если задача требует вычислять достижимость, для конечного графа допустима замена квантора по всем замкнутым подмножествам на замыкание достижимых вершин. Для проверки ацикличности начинай с непосредственных соседей. При старте с самой вершины проверка её принадлежности замыканию не различит цикл и путь длины ноль.

## Типичные диагностики (было → стало)

Полный справочник — [DIAGNOSTICS.md](../../docs/DIAGNOSTICS.md). Исправляй диапазон `from`/`to` в формуле.

| `name`                                            | Было                                               | Стало                                                            |
| ------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------- |
| `typesNotEqual`                                   | смешение ступеней в `∪` / `=`                      | выровняй типы или введи промежуточный терм                       |
| `globalNotTyped`                                  | ссылка на ещё не введённый / нетипизированный `S1` | сначала поставщик в том же или предыдущем patch                  |
| `arithmeticNotSupported` / `orderingNotSupported` | `ξ+1` или `α<β` при `ξ∈X1`                         | `Z` или `C#` ([BASE-SELECTION.md](../../docs/BASE-SELECTION.md)) |
| `globalFuncParenCall`                             | `F1(ξ)`                                            | `F1[ξ]`                                                          |
| `globalFuncWithoutArgs`                           | голое `F1` в формуле                               | `F1[…]`                                                          |
| `globalDeleted`                                   | `X1∪DEL` — ссылка на удаленную конституенту        | подставь действующее обозначение                                 |
| `radicalUsage`                                    | `R1` в теле формулы или как конституента           | `R#` только в `[…]` у `F#`/`P#`                                  |
| `invalidPropertyUsage`                            | квантор по неразмерному семейству                   | выясни, требуется ли перебор, см. раздел выше                    |
| `schemaMissingConvention`                         | `X1` без конвенции                                 | добавь предметную конвенцию                                      |
| `schemaHomonym`                                   | одинаковый термин у разных конституент             | различай термины                                                 |
| `schemaDependencyCycle`                           | круг в определениях (`F3 → P1 → F3`)               | разорви цикл: убери взаимные ссылки                              |
| `localOutOfScopeParentheses`                      | `∀a∈S P(a) & Q(a)`                                 | `∀a∈S (P(a) & Q(a))`                                             |
| `invalidFilterSyntax`                             | кривой `Fi`                                        | `Fi1[{ξ}](S1)` / `Fi1,2[D1,D2](S1)`                              |
| стиль: `card(S) > 0` / `card(S) = 0`              | проверка (не)пустоты через мощность                | `S ≠ ∅` / `S = ∅` / `A ∩ B ≠ ∅`                                  |

```ts
const analysis = tool.analyzeExpression({
  expression: 'F1(ξ)', // ошибка: скобки вызова
  cstType: CstType.TERM
});
// смотри analysis.diagnostics[].name, from, to
```

## Scratch-проверка одной формулы

Без полной схемы задачи — минимальный стенд:

```ts
const tool = new RSToolAgent();
tool.applySchemaPatch({
  items: [
    { alias: 'X1', convention: 'элементы' },
    { alias: 'S1', definitionFormal: 'ℬ(X1×X1)', convention: 'рёбра' }
  ]
});
const draft = tool.analyzeExpression({
  expression: '[ξ∈X1] Pr2(Fi1[{ξ}](S1))',
  cstType: CstType.FUNCTION
});
```

Семантику значения — отдельная маленькая КМ ([MODEL-TESTING.md](../../docs/MODEL-TESTING.md)).

## `X#`, `C#` и `Z`

Выбор основания — [BASE-SELECTION.md](../../docs/BASE-SELECTION.md).

```ts
// X# + отношение
tool.applySchemaPatch({
  items: [
    { alias: 'X1', convention: 'люди' },
    { alias: 'S1', definitionFormal: 'ℬ(X1×X1)' }
  ]
});

// Z×Z (шоколадный Ним) — без X# и C#
tool.applySchemaPatch({
  items: [{ alias: 'S1', definitionFormal: 'Z×Z', convention: 'ширина × длина' }]
});
```

## Анализ без сохранения

```ts
const analysis = tool.analyzeExpression({
  expression: 'Pr1(S1)',
  cstType: CstType.TERM
});
```

## Раскрытие структуры

```ts
const source = tool.getSessionState().items.find(item => item.alias === 'S1');
if (source) {
  const preview = tool.previewStructure({ constituentId: source.id });
  if (preview.success) {
    const projection = preview.nodes.find(node => node.definition === 'Pr2(S1)');
    // projection?.existing и projection?.definitionMatches помогают найти готовые термы.
  }
}
```

В MCP вызови `preview_structure` с числовым `constituentId` из `get_session_state`. До записи проверь, какие узлы нужны по требованиям брифа.

## Состояние сессии

```ts
const summary = tool.getSessionState(); // compact
const full = tool.getSessionState('full'); // SessionState clone
const diags = tool.listDiagnostics();
const schemaIssues = tool.listDiagnostics({ kind: 'schema' });
const modelIssues = tool.listDiagnostics({ kind: 'model' });
```

## Модель и вычисление

```ts
await tool.setModelValues({
  set: [{ target: 1, value: { '0': 'alice', '1': 'bob' } }]
});

const evalResult = tool.evaluate({ constituentId: 2 });
const scratch = tool.evaluate({ expression: '1+2', cstType: CstType.TERM });
const recalc = tool.recalculateModel();
```

Множества `S#` — кортежи `[TUPLE_ID, i, j]` по индексам `X#`; порядок во входе не важен (нормализуется). Scratch может ссылаться на производные конституенты; логические выражения — с `cstType: CstType.AXIOM`:

```ts
import { EvalStatus, TUPLE_ID } from '@rsconcept/domain';

await tool.setModelValues({
  set: [
    { target: 1, value: { 0: 'a', 1: 'b', 2: 'c' } },
    {
      target: 2,
      value: [
        [TUPLE_ID, 1, 2],
        [TUPLE_ID, 0, 1]
      ]
    } // S1: ℬ(X1×X1)
  ]
});
const closure = tool.evaluate({ constituentId: 9 }); // D9 — транзитивное замыкание
closure.status === EvalStatus.HAS_DATA; // status — число: 7
const check = tool.evaluate({ expression: 'S1⊆D9', cstType: CstType.AXIOM });
check.value === 1;
```

## Экспорт / импорт и Portal round-trip

```ts
const payload = tool.exportSession();
const restored = tool.importData(payload, 'session');

const schemaJson = tool.exportPortal({ kind: 'schema' });
const modelObj = tool.exportPortal({ kind: 'model', format: 'object' });

// Portal JSON: GET /api/agents/rsforms/:id/details (Bearer key), same shape as public /details
const session = tool.importData(portalDetailsJsonString); // kind auto
tool.listDiagnostics();
// правки…
const forPortal = tool.exportPortal({ kind: 'schema' });
```

Не передавай `/details` с `kind: 'session'`. REST и curl — [PORTAL-READ.md](../../docs/PORTAL-READ.md).

## Встраивание схемы (синтез)

```ts
const receiver = tool.createSession({ title: 'Base' });
tool.applySchemaPatch({ items: [{ alias: 'X1', term: 'человек' }] }, receiver.sessionId);

const source = tool.createSession({ title: 'Donor' });
tool.applySchemaPatch(
  {
    items: [
      { alias: 'X1', term: 'персона' },
      { alias: 'S1', definitionFormal: 'ℬ(X1)' }
    ]
  },
  source.sessionId
);

tool.setCurrentSession(receiver.sessionId);
tool.synthesize({
  sourceSessionId: source.sessionId,
  substitutions: [{ original: 'X1', substitution: 'X1' }] // source X1 → receiver X1
});
// receiver: X1 (человек), S1 = ℬ(X1)  — импортированный X1 отождествлён и удалён
```

## Образец текста ревью (не код)

После [ревью](../rs-review/SKILL.md) ответ может выглядеть так:

> **Вердикт:** схема покрывает роли и отношение подчинения; главный риск — вычисляемая «степень» задана графиком пар вместо терм-функции.
>
> **Диагностики:** 0 ошибок expression; 1 предупреждение schema (омоним термина).
>
> **Важно:** `D4` — множество пар «сотрудник — число подчинённых»; лучше `F#` с `card`.
> **Замечание:** у `S2` конвенция слишком общая («связь»).
>
> **Покрытие:** сущности и иерархия есть; нет высказывания о единственности руководителя.
>
> **Рекомендации:** (1) заменить `D4` на `F#`; (2) уточнить конвенцию `S2`; (3) при необходимости добавить `T#`. Правки не применял — жду подтверждения.

## Stdio (плоские params)

```json
{ "id": "1", "method": "applySchemaPatch", "params": { "items": [{ "alias": "X1" }] } }
{ "id": "2", "method": "setModelValues", "params": { "set": [{ "target": 1, "value": { "0": "a" } }] } }
{ "id": "3", "method": "evaluate", "params": { "constituentId": 2 } }
```

## Node-клиент

```ts
import { RSToolWrapperClient } from '@rsconcept/rstool/wrapper';

const client = new RSToolWrapperClient({ command: 'npx', args: ['rstool-wrapper'] });
await client.waitUntilReady();

await client.call('applySchemaPatch', {
  items: [{ alias: 'X1' }, { alias: 'D1', definitionFormal: '1+2' }]
});

await client.call('setModelValues', {
  set: [{ target: 1, value: { 0: 'zero', 1: 'one' } }]
});

const evalResult = await client.call('evaluate', { constituentId: 2 });
await client.close();
```

## Публикация КС через MCP

Для существующей КС с ID `123` проверь `portal_preflight` с `{ "operation": "publish", "audience": "protected", "kind": "schema", "targetId": 123 }`. Затем вызови `portal_prepare_publication` с `{ "targetId": 123 }` и покажи его сводку. После согласия передай возвращённые `publicationId` и `digest` в `portal_apply_publication` из того же рабочего пространства. Если ответ потерян, передай `publicationId` в `portal_get_publication_status` и сверь объект. [Порядок подготовки и проверки](../rs-portal/SKILL.md#замена-существующей-кс)

For hosted MCP storage errors, inspect `structuredContent.error.code` or the JSON text error. Never retry `create_session` under another workspace to bypass `SESSION_LIMIT_REACHED`: capacity belongs to the account. After `SESSION_EXPIRED`, require an explicit new session or saved import; do not silently substitute an empty model. See the runtime reference and the MCP HTTP storage policy.

## MCP: от схемы к значению

Сначала запомни прежний sessionId через get_current_session, затем создай отдельную тестовую сессию create_session. Если создание не удалось, остановись; не выполняй пример в прежней сессии. После примера агент сам сохраняет результат и очищает временную работу. В HTTP создание расходует квоту: верни прежнюю текущую сессию, если она доступна, и освободи созданную тестовую через delete_stored_session по [порядку проверки экспорта и ревизии](REFERENCE.md#управление-сохранёнными-сессиями-http). Если прежней нет, удалить свою текущую тестовую можно с allowCurrent=true. Проверь освобождение места. В библиотеке/stdio этих инструментов квоты и удаления нет: после сохранения результата заверши временный процесс; файлы пользовательского persistenceDir сохраняй.

Вызовы ниже используют плоские аргументы. После apply_schema_patch возьми реальные числовые ID из ответа; в этом примере они равны 1, 2, 3.

```json
{"name":"get_current_session","arguments":{}}
{"name":"create_session","arguments":{"initial":{"title":"Isolated MCP tutorial"}}}
{"name":"apply_schema_patch","arguments":{"items":[{"alias":"X1","convention":"First test set"},{"alias":"X2","convention":"Second test set"},{"alias":"D1","definitionFormal":"X1×X2"}]}}
{"name":"set_model_values","arguments":{"set":[{"target":1,"value":{"0":"one","1":"two"}},{"target":2,"value":{"0":"alpha"}}]}}
{"name":"evaluate","arguments":{"constituentId":3}}
```

Результат содержит `status: 7`, `statusName: "HAS_DATA"` и `value: [[-111,0,0],[-111,1,0]]`. Это множество двух кортежей `(0,0)` и `(1,0)`; `-111` — маркер кортежа. Не передавай одновременно constituentId и expression/cstType. get_current_session возвращает null в пустом workspace; get_session_storage_config и list_stored_sessions работают без текущей модели. Для чтения состояния передай существующий sessionId; ensure_session вызывай только если нужна новая сессия, иначе получишь NO_CURRENT_SESSION без создания модели.

При HTTP-квоте используй get_session_storage_config → list_stored_sessions; агент сам освобождает свои завершенные временные сессии с проверенным экспортом и соответствующими sessionRef/expectedRevision. Подтверждение пользователя для очистки не требуется. Список не продлевает TTL. После неоднозначного ответа на удаление сначала перечитай конфиг/список. Полный [сценарий освобождения квоты](https://github.com/IRBorisov/ConceptPortal/blob/main/rsconcept/rstool-mcp/HTTP.md#agent-self-service-for-account-storage).

## Превышен лимит хоста

Если HTTP MCP вернул `COMPUTE_TIMEOUT`, не повторяй то же вычисление. Получи `get_session_storage_config`, проверь текущее состояние и сократи вход или раздели задачу на более короткие операции. При `SESSION_TOO_LARGE` уменьши импорт или модель; старую превышающую лимит сессию экспортирует администратор. Без проверенного полного экспорта очистку отложи; невозможность прочитать модель не доказывает ее ненужность. После сохранения результата агент сам проверяет соответствие экспорта удаляемой редакции и выполняет очистку.

## HTTP RPC с локальной сессией

Отправь JSON в `POST /v1/rpc` с заголовками `Authorization: Bearer …` и `Content-Type: application/json`. Возьми токен из доверенной конфигурации клиента. В поле `session` передай фактический результат `exportSession()`.

```json
{"id": 1, "method": "listDiagnostics", "state": {"session": "<экспорт сессии>"}}
```

Проверь `ok` в ответе и прочитай `result` или `error.code`. [Пример на Python](../../README.md#start-the-rstool-rpc-service)
