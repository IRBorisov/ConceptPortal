''' Personal collections never confer access or edit a shared item. '''
from datetime import timedelta

from django.utils import timezone

from apps.library.models import AccessPolicy, LibraryItem, LibraryUserItem, LocationHead
from shared.EndpointTester import EndpointTester, decl_endpoint


class TestPersonalLibrary(EndpointTester):
    def setUp(self):
        super().setUp()
        self.item = LibraryItem.objects.create(
            title='Shared', owner=self.user2, read_only=True,
            location=LocationHead.COMMON, access_policy=AccessPolicy.PUBLIC
        )
        self.url = f'/api/library/{self.item.pk}/personal'

    @decl_endpoint('/api/library/{pk}/personal', method='patch')
    def test_personal_changes_are_independent(self):
        timestamp = self.item.time_update
        for data in [{'favorite': True}, {'opened': True}, {'favorite': True}]:
            self.assertEqual(self.client.patch(self.url, data).status_code, 204)
        self.assertEqual(self.client.get('/api/library/personal').data, {
            'favorites': [self.item.pk], 'recent': [self.item.pk]
        })
        self.item.refresh_from_db()
        self.assertEqual(timestamp, self.item.time_update)
        self.client.patch(self.url, {'favorite': False})
        self.assertEqual(self.client.get('/api/library/personal').data, {
            'favorites': [], 'recent': [self.item.pk]
        })
        self.item.delete()
        self.assertFalse(LibraryUserItem.objects.exists())

    @decl_endpoint('/api/library/personal', method='get')
    def test_recent_limit_and_order(self):
        now = timezone.now()
        items = [LibraryItem.objects.create(title=str(i), owner=self.user) for i in range(32)]
        LibraryUserItem.objects.bulk_create([
            LibraryUserItem(user=self.user, item=item, last_opened=now - timedelta(minutes=index))
            for index, item in enumerate(items)
        ])
        self.assertEqual(self.client.get('/api/library/personal').data['recent'], [item.pk for item in items[:30]])

    @decl_endpoint('/api/library/personal', method='get')
    def test_private_and_access_filtered(self):
        self.client.patch(self.url, {'favorite': True, 'opened': True})
        self.login2()
        empty = {'favorites': [], 'recent': []}
        self.assertEqual(self.client.get('/api/library/personal').data, empty)
        self.login()
        self.item.access_policy = AccessPolicy.PRIVATE
        self.item.save()
        self.assertEqual(self.client.get('/api/library/personal?admin=1').data, empty)
        self.assertEqual(self.client.patch(self.url + '?admin=1', {'favorite': True}).status_code, 404)
        self.toggle_admin()
        self.assertEqual(self.client.get('/api/library/personal').data, empty)
        self.assertEqual(self.client.get('/api/library/personal?admin=1').data['favorites'], [self.item.pk])
        self.logout()
        self.assertIn(self.client.get('/api/library/personal').status_code, (401, 403))
        self.assertIn(self.client.patch(self.url, {'favorite': True}).status_code, (401, 403))
