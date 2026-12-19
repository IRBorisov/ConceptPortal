from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('oss', '0017_relativization')]
    operations = [
        migrations.AddField(model_name='relativizationrow', name='review', field=models.JSONField(default=dict)),
    ]
