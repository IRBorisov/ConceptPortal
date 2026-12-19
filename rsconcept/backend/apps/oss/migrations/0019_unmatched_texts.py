from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('oss', '0018_relativization_review')]
    operations = [
        migrations.AddField(model_name='relativization', name='unmatched', field=models.JSONField(default=list)),
    ]
