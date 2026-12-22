"""Keep existing schemas as OSS inputs when switching to context functions."""
from django.conf import settings
from django.db import migrations, models
from django.utils import timezone


def check_readers(apps, db, result_ids):
    """Dropping live source links must not reveal data to additional readers."""
    items = apps.get_model('library', 'LibraryItem').objects.using(db)
    editors = apps.get_model('library', 'Editor').objects.using(db)
    users = apps.get_model(settings.AUTH_USER_MODEL).objects.using(db)
    inheritance = apps.get_model('oss', 'Inheritance').objects.using(db)
    links = apps.get_model('oss', 'Relativization').objects.using(db)

    def readers(item):
        audience = {item.owner_id}
        if item.access_policy == 'protected':
            audience.update(editors.filter(item_id=item.pk).values_list('editor_id', flat=True))
        return set(users.filter(pk__in=audience, is_staff=False).values_list('pk', flat=True))

    dependencies = []
    for result in items.filter(pk__in=result_ids):
        seen = set()
        pending = {result.pk}
        while pending:
            seen.update(pending)
            parents = set(links.filter(operation__result_id__in=pending).values_list('source_id', flat=True))
            parents.update(inheritance.filter(child__schema_id__in=pending)
                           .values_list('parent__schema_id', flat=True).distinct())
            pending = parents - seen
        # Retain the complete source set even if upstream operations later change.
        sources = seen - {result.pk}
        dependencies.extend((result.pk, source_id) for source_id in sources)
        for source in items.filter(pk__in=sources).exclude(access_policy='public'):
            if result.access_policy == 'public' or readers(result) - readers(source):
                raise RuntimeError(
                    f'Check access to schema {result.pk} before detaching it from source {source.pk}.'
                )
    return dependencies


def detach_results(apps, schema_editor):
    """Keep node and schema ids, outgoing arguments, replicas and downstream inheritance."""
    db = schema_editor.connection.alias
    operations = apps.get_model('oss', 'Operation').objects.using(db).filter(operation_type='relativization')
    nodes = list(operations.values_list('pk', 'oss_id', 'result_id'))
    if not nodes:
        return
    ids = {pk for pk, _, _ in nodes}
    results = {result for _, _, result in nodes if result is not None}
    dependencies = check_readers(apps, db, results)
    detached = apps.get_model('oss', 'DetachedSource')
    detached.objects.using(db).bulk_create([
        detached(result_id=result_id, source_id=source_id) for result_id, source_id in dependencies
    ])
    # Only delete edges owned by the old operation. RelativizationRow cascades
    # from Relativization, leaving the referenced constituents in the schema.
    for model in ('Argument', 'Inheritance', 'Substitution', 'Relativization'):
        apps.get_model('oss', model).objects.using(db).filter(operation_id__in=ids).delete()
    operations.filter(pk__in=ids).update(operation_type='input')
    touched = results | {oss for _, oss, _ in nodes}
    apps.get_model('library', 'LibraryItem').objects.using(db).filter(pk__in=touched).update(
        time_update=timezone.now(),
    )


class Migration(migrations.Migration):
    dependencies = [('oss', '0017_relativization')]
    operations = [
        migrations.CreateModel(
            name='DetachedSource',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('result', models.ForeignKey(on_delete=models.CASCADE, related_name='+', to='library.libraryitem')),
                ('source', models.ForeignKey(null=True, on_delete=models.SET_NULL, related_name='+',
                                            to='library.libraryitem')),
            ],
            options={'unique_together': {('result', 'source')}},
        ),
        migrations.RunPython(detach_results),
    ]
