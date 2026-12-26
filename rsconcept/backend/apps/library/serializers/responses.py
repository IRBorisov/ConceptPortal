''' Utility serializers for REST API schema - SHOULD NOT BE ACCESSED DIRECTLY. '''
from rest_framework import serializers

from shared.serializers import StrictSerializer


class NewVersionResponse(StrictSerializer):
    ''' Serializer: Create version response. '''
    version = serializers.IntegerField()
    schema = serializers.JSONField()


class LibraryPersonalSerializer(StrictSerializer):
    ''' Personal library collections. '''
    favorites = serializers.ListField(child=serializers.IntegerField())
    recent = serializers.ListField(child=serializers.IntegerField())


class LibraryContextSearchResponseSerializer(StrictSerializer):
    ''' Serializer: library context search response. '''
    snippets = serializers.DictField(child=serializers.CharField(), required=False)
    hidden_oss_schema_ids = serializers.ListField(child=serializers.IntegerField(), required=False)
    ids = serializers.ListField(child=serializers.IntegerField())
