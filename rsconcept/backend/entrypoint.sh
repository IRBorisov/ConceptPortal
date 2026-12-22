set -e

# Before doing anything wait for database to come online
if [ "$DB_ENGINE" = "django.db.backends.postgresql_psycopg2" ]
then
    echo "Waiting DB..."

    while ! nc -z $DB_HOST $DB_PORT;
    do
      sleep 0.1
    done

    echo "Ready!"
fi

cd "$APP_HOME"
python manage.py collectstatic --noinput --clear
python manage.py migrate

# Execute given input command
exec "$@"
