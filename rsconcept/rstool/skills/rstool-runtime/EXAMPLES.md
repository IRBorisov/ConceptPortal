# ЯРЭ и rstool — примеры

Примеры независимы, если не указано иное. `tool` — экземпляр `RSToolAgent`. [Запуск](SKILL.md) · [Контракт](REFERENCE.md) · [Выбор задачи](../rstool/SKILL.md)

[Полные сценарии и запуск](../../examples/README.md) · [Подчинение](../../examples/subordination/NOTES.md) · [Синтез](../../examples/kinship-subordination/NOTES.md)

## Последовательные правки модели

```ts
const session = tool.createSession();
tool.applySchemaPatch({ items: [{ alias: 'X1', term: 'узлы', convention: 'вершины графа' }] }, session.sessionId);
await tool.setModelValues({ set: [{ target: 1, value: { 0: 'a' } }] }, session.sessionId);
tool.applySchemaPatch({ items: [{ alias: 'D1', term: 'число узлов', definitionFormal: 'card(X1)' }] }, session.sessionId);
```

Дожидайся записи перед следующей правкой той же сессии. [Обработка конфликта](REFERENCE.md#целостность-сессий).

## Схема: batch patch

```ts
import { CstType, RSToolAgent } from '@rsconcept/rstool';

const tool = new RSToolAgent();

const result = tool.applySchemaPatch({
  initial: { title: 'Example' },
  commitMessage: 'initial',
  items: [
    { alias: 'X1', term: 'узлы', convention: 'вершины графа' },
    { alias: 'S1', term: 'рёбра', convention: 'пары из начала и конца ребра', definitionFormal: 'ℬ(X1×X1)' },
    { alias: 'D1', term: 'начала рёбер', definitionFormal: 'Pr1(S1)' }
  ]
});

console.log(result.summary.itemCount, result.success);
```

## Терм-функция вместо множества пар

Правила — [CONCEPTUAL-SCHEMA.md](../../docs/CONCEPTUAL-SCHEMA.md), раздел «Терм-функция вместо множества пар».

### Было: граф и чтение через фильтр

```ts
tool.applySchemaPatch({
  items: [
    { alias: 'X1', term: 'узлы', convention: 'вершины графа' },
    { alias: 'S1', term: 'рёбра', definitionFormal: 'ℬ(X1×X1)', convention: 'пары из начала и конца ребра' },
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

Чтобы узнать степень узла, нужно извлечь вторую компоненту пары. [Как сохранить тип при замене графика](../../docs/CONCEPTUAL-SCHEMA.md#как-переписывать).

### Стало: терм-функции и вызовы

```ts
tool.applySchemaPatch({
  items: [
    { alias: 'X1', term: 'узлы', convention: 'вершины графа' },
    { alias: 'S1', term: 'рёбра', definitionFormal: 'ℬ(X1×X1)', convention: 'пары из начала и конца ребра' },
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
    { alias: 'X1', term: 'документы', convention: 'публикации в каталоге' },
    { alias: 'X2', term: 'лица', convention: 'участники проекта' },
    { alias: 'S1', term: 'авторство', definitionFormal: 'ℬ(X1×X2)', convention: 'пары из документа и его автора' },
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

ЯРЭ не проверяет текст конвенции. Ограничения вырази формулами.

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
    { alias: 'X1', term: 'узлы', convention: 'вершины графа' },
    { alias: 'S1', term: 'рёбра', definitionFormal: 'ℬ(X1×X1)', convention: 'пары из начала и конца ребра' }
  ]
});
const draft = tool.analyzeExpression({
  expression: '[ξ∈X1] Pr2(Fi1[{ξ}](S1))',
  cstType: CstType.FUNCTION
});
```

Далее используй эту схему для раскрытия структуры. [Проверка смысла на модели](../../docs/MODEL-TESTING.md).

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

В открытой сессии проверь состояние и диагностики.

```ts
const summary = tool.getSessionState(); // compact
const full = tool.getSessionState('full'); // SessionState clone
const diags = tool.listDiagnostics();
const schemaIssues = tool.listDiagnostics({ kind: 'schema' });
const modelIssues = tool.listDiagnostics({ kind: 'model' });
```

## Модель и вычисление

Продолжи [пример пакетной правки](#схема-batch-patch). Для `S1` задай пары индексов из `X1`. ID возьми из `result.applied`.

```ts
import { TUPLE_ID } from '@rsconcept/domain';

const ids = Object.fromEntries(result.applied.map(item => [item.alias, item.id]));
await tool.setModelValues({
  set: [
    { target: ids.X1, value: { 0: 'a', 1: 'b', 2: 'c' } },
    { target: ids.S1, value: [[TUPLE_ID, 1, 2], [TUPLE_ID, 0, 1]] }
  ]
});
const edges = tool.evaluate({ constituentId: ids.S1 }); // две заданные пары
const starts = tool.evaluate({ constituentId: ids.D1 }); // [0, 1], HAS_DATA
const check = tool.evaluate({ expression: 'D1⊆X1', cstType: CstType.AXIOM }); // 1
const recalc = tool.recalculateModel();
```

## Экспорт / импорт и Portal round-trip

Продолжи пример с моделью. Для импорта КС с Portal подставь полный ответ `/details`.

```ts
const payload = tool.exportSession();
const restored = tool.importData(payload, 'session');

const schemaJson = tool.exportPortal({ kind: 'schema' });
const modelObj = tool.exportPortal({ kind: 'model', format: 'object' });

const session = tool.importData(portalDetailsJsonString, 'portal-details');
tool.listDiagnostics();
// правки…
const forPortal = tool.exportPortal({ kind: 'schema' });
```

Не передавай `/details` с `kind: 'session'`. REST и curl — [PORTAL-READ.md](../../docs/PORTAL-READ.md).

## Встраивание схемы (синтез)

```ts
const receiver = tool.createSession({ title: 'Base' });
tool.applySchemaPatch({ items: [{ alias: 'X1', term: 'люди', convention: 'участники проекта' }] });

const source = tool.createSession({ title: 'Donor' });
tool.applySchemaPatch({
  items: [
    { alias: 'X1', term: 'сотрудники', convention: 'участники проекта' },
    { alias: 'S1', term: 'руководители', convention: 'участники, руководящие проектом', definitionFormal: 'ℬ(X1)' }
  ]
});

tool.setCurrentSession(receiver.sessionId);
const result = tool.synthesize({
  sourceSessionId: source.sessionId,
  substitutions: [{ original: 'X1', substitution: 'X1' }] // источник → приёмник
});
console.log(result.aliasMapping, result.summary.items); // в приёмнике остались X1 и S1
```

## Пример ревью

> Схема выражает подчинение, но не гарантирует единственность руководителя. В сценарии с двумя руководителями все аксиомы истинны. Если по заданию руководитель один, добавь аксиому и проверь её на этом сценарии.
>
> В `D4` число подчинённых записано парами «сотрудник — число». Если нужен только расчёт по сотруднику, задай терм-функцию с `card`.

## Stdio (плоские params)

Запусти `npx rstool-wrapper` без сохранённой сессии. После `ready` отправляй по одной строке, проверяя `ok` в каждом ответе. Возьми ID из `result.applied` первого ответа. Здесь `X1` получила ID 1, `D1` — 2.

```jsonl
{"id":"1","method":"applySchemaPatch","params":{"items":[{"alias":"X1","term":"узлы","convention":"вершины графа"},{"alias":"D1","term":"число узлов","definitionFormal":"card(X1)"}]}}
{"id":"2","method":"setModelValues","params":{"set":[{"target":1,"value":{"0":"a"}}]}}
{"id":"3","method":"evaluate","params":{"constituentId":2}}
```

Ожидаемый результат — `value: 1`, `statusName: "HAS_DATA"`.

[Пример для Node.js](../../examples/agent-client.ts)

## Правка шифра КС через MCP

Подставь ID и редакцию из `portal_preflight` при `can_write: true`. Пример аргументов `portal_update_item`

```json
{"targetId":42,"expectedTimeUpdate":"2026-12-01T09:00:00.123456Z","alias":"2. Ресурсы"}
```

## Перенос через MCP

Подставь ID, исходный путь и редакцию из `portal_preflight` при `target.can_manage: true` и согласованный новый путь в `location`. Пример аргументов `portal_set_location`

```json
{"targetId":42,"expectedTimeUpdate":"2026-12-01T09:00:00.123456Z","expectedLocation":"/U","location":"/U/Дипломы/DEMO001"}
```

## Публикация КС через MCP

Для существующей КС с ID `123` проверь `portal_preflight` с `{ "operation": "publish", "audience": "protected", "kind": "schema", "targetId": 123 }`. Затем вызови `portal_prepare_publication` с `{ "targetId": 123 }` и покажи его сводку. После согласия передай возвращённые `publicationId` и `digest` в `portal_apply_publication` из того же рабочего пространства. Если ответ потерян, передай `publicationId` в `portal_get_publication_status` и сверь объект. [Порядок подготовки и проверки](../rs-portal/SKILL.md#замена-существующей-кс)

## MCP: от схемы к значению

Запомни прежний ID через `get_current_session`. Если `create_session` не удался, остановись. Выполняй пример только в новой сессии. Подставь ID из `apply_schema_patch`.

```jsonl
{"name":"get_current_session","arguments":{}}
{"name":"create_session","arguments":{"initial":{"title":"Isolated MCP tutorial"}}}
{"name":"apply_schema_patch","arguments":{"items":[{"alias":"X1","term":"rows","convention":"row labels"},{"alias":"X2","term":"columns","convention":"column labels"},{"alias":"D1","term":"cells","definitionFormal":"X1×X2"}]}}
{"name":"set_model_values","arguments":{"set":[{"target":1,"value":{"0":"one","1":"two"}},{"target":2,"value":{"0":"alpha"}}]}}
{"name":"evaluate","arguments":{"constituentId":3}}
```

Ожидай `status: 7`, `statusName: "HAS_DATA"` и `value: [[-111,0,0],[-111,1,0]]`. Это множество пар `(0,0)` и `(1,0)`. Маркер кортежа — `-111`.

После проверки сохрани результат. В HTTP MCP верни прежнюю сессию, если она доступна, и освободи тестовую по [протоколу очистки](REFERENCE.md#управление-сохранёнными-сессиями-http-mcp). При превышении лимитов [проверь код ошибки](REFERENCE.md#ограничения-http-mcp).

## HTTP RPC с локальной сессией

Отправь JSON в `POST /v1/rpc` с заголовками `Authorization: Bearer …` и `Content-Type: application/json`. Возьми токен из доверенной конфигурации клиента. В поле `session` передай фактический результат `exportSession()`.

```json
{"id": 1, "method": "listDiagnostics", "state": {"session": "<экспорт сессии>"}}
```

Проверь `ok` в ответе и прочитай `result` или `error.code`. [Пример на Python](../../README.md#start-the-rstool-rpc-service)
