''' Coordinated library card changes within the caller's transaction. '''
from datetime import timedelta

from django.db.models import F
from django.db.models.functions import Greatest
from django.utils import timezone

from apps.oss.models import Operation, OperationSchema
from shared import permissions

from ..models import LibraryItem, LibraryItemType

TEXT_FIELDS = {'alias', 'title', 'description'}


def lock_card(pk: int, changes: dict) -> tuple[LibraryItem | None, list[LibraryItem]]:
    ''' Lock graphs in ID order before their results, matching OSS cascades.

    Evaluate the graph query here. Deferring it until synchronization would
    take locks in the opposite order. Keep the locks through authorization
    and apply_card_changes in the same transaction.
    '''
    graphs = []
    if TEXT_FIELDS.intersection(changes):
        parents = Operation.objects.filter(result_id=pk).values('oss_id')
        graphs = list(LibraryItem.objects.select_for_update().filter(pk__in=parents).order_by('pk'))
    item = LibraryItem.objects.select_for_update().filter(pk=pk).first()
    return item, graphs


def _next_revision():
    ''' Advance each affected row, including rows with a future timestamp. '''
    return Greatest(timezone.now(), F('time_update') + timedelta(microseconds=1))


def apply_card_changes(item: LibraryItem, graphs: list[LibraryItem], changes: dict, user) -> int:
    ''' Lock and update children using the original ownership and location. '''
    values = {('owner_id' if key == 'owner' else key): value for key, value in changes.items()}
    delta = {key: value for key, value in values.items() if getattr(item, key) != value}
    if not delta:
        return 0

    cascade = {key: delta[key] for key in ('owner_id', 'read_only') if key in delta}
    count = 0
    if cascade and item.item_type == LibraryItemType.OPERATION_SCHEMA:
        # Two graphs may share multiple results. Lock them in the same order.
        children = OperationSchema.owned_schemasQ(item)
        ids = list(children.select_for_update(of=('self',)).order_by('pk').values_list('pk', flat=True))
        count = LibraryItem.objects.filter(pk__in=ids).update(**cascade, time_update=_next_revision())

    LibraryItem.objects.filter(pk=item.pk).update(**delta, time_update=_next_revision())
    if item.item_type == LibraryItemType.RSFORM and TEXT_FIELDS.intersection(delta):
        # A short rename must not replace a graph-specific title or description.
        # Imported results can also appear in someone else's graph.
        operations = Operation.objects.filter(result=item)
        editable = [graph.pk for graph in graphs if permissions.can_edit_item(user, graph)]
        LibraryItem.objects.filter(pk__in=editable).update(time_update=_next_revision())
        operations.filter(oss_id__in=editable).update(**{k: v for k, v in delta.items() if k in TEXT_FIELDS})
    item.refresh_from_db()
    return count
