''' Personal library state, independent of item revisions. '''
from django.db import models

from apps.users.models import User


class LibraryUserItem(models.Model):
    ''' One private preference record per user and library item. '''
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    item = models.ForeignKey('library.LibraryItem', on_delete=models.CASCADE)
    favorite = models.BooleanField(default=False)
    last_opened = models.DateTimeField(null=True)

    class Meta:
        ''' Unique preference and ordered lookups per account. '''
        constraints = [
            models.UniqueConstraint(fields=['user', 'item'], name='unique_library_user_item')
        ]
        indexes = [models.Index(fields=['user', '-last_opened'], name='library_recent_items')]
