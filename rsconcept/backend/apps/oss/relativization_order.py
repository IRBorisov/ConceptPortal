''' Preserve the editor's order when refreshing a linked relativization. '''
from collections import defaultdict

from apps.rsform.models import Constituenta, RSForm, RSFormCached

from .propagation_state import order_requested
from .relativization import ARTIFACT_ROLES


def _insert_new(
    current: list[int], source_id: int, projected: list[tuple[dict, int]], created: set[int],
    outputs: dict[int, list[int]],
) -> list[int]:
    # Only actual successors anchor an insertion. A copied base set, for example,
    # is an artifact, whereas its context structure is the successor.
    anchors = {}
    additions = defaultdict(list)
    for proposal, pk in projected:
        origin = proposal['origin']
        if pk in created:
            additions[origin].append(pk)
        elif proposal['role'] not in ARTIFACT_ROLES:
            anchors[origin] = pk

    # Keep consecutive additions together even if the calculator ranked them
    # differently. Own rows and all surviving projected rows keep their order.
    after: dict[int | None, list[int]] = defaultdict(list)
    previous = None
    source = Constituenta.objects.filter(schema_id=source_id).order_by('order')
    for origin in source.values_list('pk', flat=True):
        previous = anchors.get(origin, previous)
        if origin in additions:
            after[previous].extend(additions[origin])

    result = []
    for pk in current:
        if pk not in created:
            result.append(pk)
            result.extend(after.get(pk, []))
    result.extend(after[None])
    # The shared accessor has no source row. Insert it at its first use so
    # introducing the first call doesn't send that caller to the end.
    for pk in additions[None]:
        users = set(outputs[pk])
        index = next((i for i, row in enumerate(result) if row in users), len(result))
        result.insert(index, pk)
    return result


def apply_projection_order(
    schema: RSFormCached, source_id: int, projected: list[tuple[dict, int]], created: set[int],
) -> bool:
    ''' Use calculated order on explicit reordering, otherwise only insert and repair dependencies. '''
    current = [row.pk for row in schema.cache.constituents]
    graph = RSForm.graph_formal(schema.cache.constituents, schema.cache.by_alias)
    preferred = current
    if order_requested(source_id):
        managed = {pk for _, pk in projected}
        ordered = iter(pk for _, pk in projected)
        preferred = [next(ordered) if pk in managed else pk for pk in current]
    elif created:
        preferred = _insert_new(current, source_id, projected, created, graph.outputs)

    rank = {pk: index for index, pk in enumerate(preferred)}
    if any(rank[src] > rank[dest] for dest in preferred for src in graph.inputs[dest]):
        preferred = graph.sort_stable(preferred)
    if preferred == current:
        return False
    schema.cache.constituents = [schema.cache.by_id[pk] for pk in preferred]
    RSForm.save_order(schema.cache.constituents)
    return True
