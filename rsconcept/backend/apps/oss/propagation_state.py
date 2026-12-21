''' State shared by the existing cascade and the projection batch. '''
from contextvars import ContextVar

from apps.library.models import LibraryItem

# A schema may have both content edits and an explicit move in the same batch.
changed_schemas: ContextVar[dict[int, bool] | None] = ContextVar('oss_projection_batch', default=None)


def mark_schema(schema_id: int, *, reordered: bool = False) -> None:
    ''' Record affected inputs while the normal OSS cascade is running. '''
    work = changed_schemas.get()
    if work is not None:
        work[schema_id] = reordered or work.get(schema_id, False)


def order_requested(schema_id: int) -> bool:
    ''' Only an explicit move or order restoration requests a fresh projection order. '''
    work = changed_schemas.get()
    return work is not None and work.get(schema_id, False)


def touch_schema(schema_id: int) -> None:
    ''' Bump the revision and schedule refresh after propagated content changes. '''
    LibraryItem.objects.get(pk=schema_id).save(update_fields=['time_update'])
    mark_schema(schema_id)
