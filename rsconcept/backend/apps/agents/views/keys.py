''' Views: API key management (session auth only). '''
from typing import cast

from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import status as c
from rest_framework import viewsets
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.request import Request
from rest_framework.response import Response

from apps.users.models import User

from ..models import ApiKey
from ..permissions import IsSessionUser
from ..services.quota import MAX_ACTIVE_KEYS, too_many_active_keys
from ..serializers import (
    ApiKeyCreatedSerializer,
    ApiKeyCreateSerializer,
    ApiKeySerializer,
    ApiKeyUpdateSerializer
)


KEY_ID = OpenApiParameter('id', int, OpenApiParameter.PATH)


@extend_schema(tags=['Agents'])
@extend_schema_view(
    list=extend_schema(summary='List own API keys', responses={c.HTTP_200_OK: ApiKeySerializer(many=True)}),
    create=extend_schema(
        summary='Create API key (secret shown once)',
        request=ApiKeyCreateSerializer,
        responses={c.HTTP_201_CREATED: ApiKeyCreatedSerializer},
    ),
    partial_update=extend_schema(
        summary='Rename API key',
        parameters=[KEY_ID],
        request=ApiKeyUpdateSerializer,
        responses={c.HTTP_200_OK: ApiKeySerializer},
    ),
    destroy=extend_schema(summary='Revoke API key', parameters=[KEY_ID], responses={c.HTTP_204_NO_CONTENT: None}),
)
class ApiKeyViewSet(viewsets.ViewSet):
    ''' CRUD for the current user's API keys. Session auth only. '''
    authentication_classes = [SessionAuthentication]
    permission_classes = [IsSessionUser]

    def list(self, request: Request) -> Response:
        keys = ApiKey.objects.filter(owner=self._owner(request), revoked_at__isnull=True)
        return Response(ApiKeySerializer(keys, many=True).data)

    def create(self, request: Request) -> Response:
        serializer = ApiKeyCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        owner = self._owner(request)
        unlimited = serializer.validated_data['unlimited_requests']
        if unlimited and not owner.is_staff:
            raise PermissionDenied()
        with transaction.atomic():
            # Row lock on Postgres. SQLite drops SELECT FOR UPDATE, so a same-value
            # UPDATE is what actually starts the write transaction there.
            User.objects.filter(pk=owner.pk).update(is_active=F('is_active'))
            active = ApiKey.objects.filter(owner=owner, revoked_at__isnull=True).filter(
                Q(expires_at__isnull=True) | Q(expires_at__gt=timezone.now()),
            ).count()
            if active >= MAX_ACTIVE_KEYS:
                raise ValidationError({'label': too_many_active_keys()})
            key, secret = ApiKey.create_for_user(
                owner=owner,
                unlimited_requests=unlimited,
                label=serializer.validated_data['label'],
                scopes=serializer.validated_data['scopes'],
                expires_at=serializer.validated_data['expires_at'],
            )
        payload = {
            'id': key.id,
            'label': key.label,
            'prefix': key.prefix,
            'created_at': key.created_at,
            'secret': secret,
            'unlimited_requests': key.unlimited_requests,
            'scopes': key.scopes,
            'expires_at': key.expires_at,
        }
        return Response(ApiKeyCreatedSerializer(payload).data, status=c.HTTP_201_CREATED)

    def partial_update(self, request: Request, pk=None) -> Response:
        key = self._active_owned_key(request, pk)
        if key is None:
            return Response(status=c.HTTP_404_NOT_FOUND)
        serializer = ApiKeyUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        key.label = serializer.validated_data['label']
        key.save(update_fields=['label'])
        return Response(ApiKeySerializer(key).data)

    def destroy(self, request: Request, pk=None) -> Response:
        key = self._active_owned_key(request, pk)
        if key is None:
            return Response(status=c.HTTP_404_NOT_FOUND)
        key.revoke()
        return Response(status=c.HTTP_204_NO_CONTENT)

    def _active_owned_key(self, request: Request, pk) -> ApiKey | None:
        ''' Own active key, or None when the id is missing or not an integer. '''
        try:
            key_id = int(pk)
        except (TypeError, ValueError):
            return None
        try:
            return ApiKey.objects.get(pk=key_id, owner=self._owner(request), revoked_at__isnull=True)
        except ApiKey.DoesNotExist:
            return None

    def _owner(self, request: Request) -> User:
        return cast(User, request.user)
