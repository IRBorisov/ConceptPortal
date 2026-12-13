''' Personal collections in the library. '''
from typing import cast

from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.request import Request
from rest_framework.response import Response

from apps.users.models import User
from shared import permissions

from .. import serializers as s
from ..models import LibraryUserItem
from ..services.context_search import get_accessible_items_queryset

RECENT_LIMIT = 30
ADMIN = OpenApiParameter('admin', int, enum=[0, 1], description='Include all items in staff admin mode')


def _accessible_items(request: Request):
    admin = request.user.is_staff and request.query_params.get('admin') == '1'
    return get_accessible_items_queryset(request.user, all_items=admin)


@extend_schema(tags=['Library'])
class LibraryPersonalView(generics.GenericAPIView):
    ''' Only return ids the current account can still access. '''
    permission_classes = (permissions.GlobalUser,)
    serializer_class = s.LibraryPersonalSerializer

    @extend_schema(parameters=[ADMIN], responses={status.HTTP_200_OK: s.LibraryPersonalSerializer})
    def get(self, request: Request) -> Response:
        records = LibraryUserItem.objects.filter(user=cast(User, request.user), item_id__in=_accessible_items(request))
        recent = records.filter(last_opened__isnull=False).order_by('-last_opened', '-pk')
        data = {
            'favorites': records.filter(favorite=True).values_list('item_id', flat=True),
            'recent': recent.values_list('item_id', flat=True)[:RECENT_LIMIT],
        }
        return Response(self.get_serializer(data).data)


@extend_schema(tags=['Library'])
class LibraryPersonalItemView(generics.GenericAPIView):
    ''' Change only the caller's preferences, even for a read-only item. '''
    permission_classes = (permissions.GlobalUser,)
    serializer_class = s.LibraryPersonalUpdateSerializer

    @extend_schema(parameters=[ADMIN], responses={status.HTTP_204_NO_CONTENT: None})
    def patch(self, request: Request, pk: int) -> Response:
        item = get_object_or_404(_accessible_items(request), pk=pk)
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        changes = dict(serializer.validated_data)
        if changes.pop('opened', False):
            changes['last_opened'] = timezone.now()
        LibraryUserItem.objects.update_or_create(user=cast(User, request.user), item=item, defaults=changes)
        return Response(status=status.HTTP_204_NO_CONTENT)
