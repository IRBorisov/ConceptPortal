''' Persist owner-controlled library attributes.

The library UI and the agent API share these writes. ``QuerySet.update`` skips
``LibraryItem.save``, so ``time_update`` stays put — the same rule the library
endpoints already follow. An OSS update also copies the field onto result
schemas that share the owner and the current folder.
'''
from django.db import transaction

from apps.oss.models import OperationSchema

from ..models import LibraryItem, LibraryItemType


def set_item_location(item: LibraryItem, location: str) -> None:
    ''' Move the item. Owned OSS results in the same folder move with it. '''
    _set_cascaded_field(item, 'location', location)


def set_item_access_policy(item: LibraryItem, access_policy: str) -> None:
    ''' Set access policy. Owned OSS results in the same folder follow it. '''
    _set_cascaded_field(item, 'access_policy', access_policy)


def lock_owned_schema_ids(item: LibraryItem) -> list[int]:
    ''' Lock results in ID order after locking the OSS. Two graphs can share results. '''
    children = OperationSchema.owned_schemasQ(item)
    return list(children.select_for_update(of=('self',)).order_by('pk').values_list('pk', flat=True))


def _set_cascaded_field(item: LibraryItem, field: str, value: str) -> None:
    ''' Write one field, cascading it across an OSS and its owned results.

    The row is locked and read again inside the transaction. The cascade then
    uses that folder, so a move that committed earlier is not applied on top of
    a stale copy.
    '''
    with transaction.atomic():
        try:
            locked = LibraryItem.objects.select_for_update().get(pk=item.pk)
        except LibraryItem.DoesNotExist:
            return
        if getattr(locked, field) == value:
            setattr(item, field, value)
            return
        if locked.item_type == LibraryItemType.OPERATION_SCHEMA:
            ids = lock_owned_schema_ids(locked)
            LibraryItem.objects.filter(pk__in=ids).update(**{field: value})
        setattr(item, field, value)
        LibraryItem.objects.filter(pk=item.pk).update(**{field: value})
