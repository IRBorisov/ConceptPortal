''' Rotating OAuth refresh tokens for Portal-issued MCP access. '''
from django.db import models

from .AgentMcpGrant import AgentMcpGrant


class AgentMcpRefreshToken(models.Model):
    ''' Store an opaque token digest and its authorization lineage. '''

    grant = models.OneToOneField(AgentMcpGrant, on_delete=models.CASCADE, related_name='refresh_token')
    token_hash = models.CharField(max_length=64, unique=True)
    family = models.UUIDField(db_index=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True)
