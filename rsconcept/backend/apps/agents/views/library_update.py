''' Revision-guarded edits of one library card, independent of its item type. '''
from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.library.services.card_update import TEXT_FIELDS, apply_card_changes, lock_card
from apps.users.models import User
from shared import permissions
from shared.concurrency import Conflict
from shared.serializers import StrictSerializer

from .base import AgentItemView
from .description import DescriptionTextField


MANAGEMENT_FIELDS = {'owner', 'read_only', 'visible'}


class LibraryUpdateSerializer(StrictSerializer):
    ''' Omitted fields are unchanged. Require JSON booleans and a numeric owner ID. '''
    expected_time_update = serializers.DateTimeField()
    title = DescriptionTextField(required=False)
    alias = DescriptionTextField(required=False, allow_blank=True, max_length=255)
    description = DescriptionTextField(required=False, allow_blank=True, trim_whitespace=False, max_length=100000)
    visible = serializers.BooleanField(required=False)
    read_only = serializers.BooleanField(required=False)  # type: ignore[assignment]
    owner = serializers.IntegerField(required=False, min_value=1, max_value=2**53 - 1)

    def validate(self, attrs):
        if not (TEXT_FIELDS | MANAGEMENT_FIELDS).intersection(attrs):
            raise ValidationError('Supply at least one field to change.')
        for key, kind in (('owner', int), ('visible', bool), ('read_only', bool)):
            if key not in attrs:
                continue
            value = self.initial_data[key]
            if not isinstance(value, kind) or (key == 'owner' and isinstance(value, bool)):
                raise ValidationError({key: 'Unexpected JSON type.'})
        return attrs


class LibraryUpdateResult(StrictSerializer):
    ''' Small receipt remains usable after a transfer removes read access. '''
    id = serializers.IntegerField()
    time_update = serializers.DateTimeField()
    cascaded = serializers.IntegerField()


class AgentLibraryUpdateView(AgentItemView):
    ''' Edit metadata, transfer ownership or set flags in a single atomic patch. '''
    agent_action = 'library.update'

    @extend_schema(tags=['Agents'], request=LibraryUpdateSerializer, responses={200: LibraryUpdateResult, 409: dict})
    @transaction.atomic
    def patch(self, request, pk: int):
        ''' Check all permissions against the original row. Unlocking is a separate step. '''
        serializer = LibraryUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        changes = dict(serializer.validated_data)
        expected = changes.pop('expected_time_update')
        item, graphs = lock_card(pk, changes)
        if item is None:
            raise NotFound()
        if MANAGEMENT_FIELDS.intersection(changes) and not (
            request.user.is_staff or (item.owner_id == request.user.pk
                                      and permissions.can_read_library_item(request.user, item))
        ):
            raise PermissionDenied()
        if TEXT_FIELDS.intersection(changes):
            self._require_edit(item)
        if item.time_update != expected:
            raise Conflict('Library item changed. Read it again before editing.')
        if 'owner' in changes and not User.objects.filter(pk=changes['owner'], is_active=True).exists():
            raise ValidationError({'owner': 'Expected an active user ID.'})
        count = apply_card_changes(item, graphs, changes, request.user)
        self._log('library.update', 200, summary=', '.join(sorted(changes)), item=item)
        return Response(LibraryUpdateResult({'id': pk, 'time_update': item.time_update, 'cascaded': count}).data)
