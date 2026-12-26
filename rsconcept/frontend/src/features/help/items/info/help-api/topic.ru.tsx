import { Link } from 'react-router';

import { useTx } from '@/i18n/use-tx';

import { urls } from '@/app';

import { TextURL } from '@/components/control';
import { external_urls } from '@/utils/constants';

export function HelpAPIRu() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.general.restApi')}</h1>
      <p>В качестве программного интерфейса сервера используется REST API, реализованный с помощью Django.</p>
      <p>
        С описанием интерфейса можно ознакомиться <TextURL text='по ссылке' href={external_urls.restAPI} />.
      </p>

      <h2>Прямой доступ по API-ключу</h2>
      <p>Используйте API-ключ для скриптов и сервисов, которые обращаются к REST API от имени вашего аккаунта.</p>
      <ol>
        <li>
          Откройте{' '}
          <Link className='text-primary hover:underline' to={urls.profile}>
            профиль
          </Link>{' '}
          и вкладку «{tx('tx.agents.tab.keys')}». Укажите имя и срок действия ключа. Для просмотра выберите «
          {tx('tx.agents.key.accessLevel.read')}», для изменения объектов — «{tx('tx.agents.key.accessLevel.write')}».
          Нажмите «{tx('tx.agents.key.create')}».
        </li>
        <li>Сохраните секрет в защищённом хранилище. Портал показывает его один раз после создания ключа.</li>
        <li>
          Отправляйте запросы по HTTPS на <code className='break-all'>{external_urls.restAPI}/api/agents</code> с
          заголовком <code>Authorization: Bearer &lt;API_KEY&gt;</code>. Запрос <code>GET /api/agents/me</code> покажет
          аккаунт, права и срок действия ключа.
        </li>
        <li>
          Чтобы отключить интеграцию или заменить скомпрометированный ключ, отзовите ключ на вкладке «
          {tx('tx.agents.tab.keys')}».
        </li>
      </ol>
      <p>
        На вкладке «{tx('tx.agents.tab.activity')}» видны время, объект и результат каждой операции. Если для записи
        доступен текст запроса, нажмите «{tx('tx.agents.log.request')}», чтобы прочитать его. Нажмите ещё раз, чтобы
        свернуть.
      </p>
      <p>
        Администраторы могут выбрать «{tx('tx.agents.key.unlimited')}» при выпуске ключа. С правом записи ключ позволяет
        менять и чужие закрытые схемы. Защита от записи сохраняется. Чтобы вернуть лимиты, отзовите ключ и создайте
        обычный.
      </p>

      <h2>Подключение MCP через OAuth</h2>
      <ol>
        <li>
          Добавьте адрес рабочего пространства RSTool в MCP-клиент с поддержкой Streamable HTTP и OAuth. Например,{' '}
          <code className='break-all'>https://mcp.acconcept.ru/mcp/work</code>. В пути{' '}
          <code>/mcp/&lt;workspace&gt;</code> укажите имя своего рабочего пространства.
        </li>
        <li>
          Клиент обнаружит сервер авторизации Портала. Совместимый клиент зарегистрируется динамически и откроет
          авторизацию с PKCE S256. Войдите в Портал в браузере, проверьте адрес MCP и разрешите запрошенные права.
        </li>
        <li>
          Для чтения клиент запрашивает <code>portal.read</code>. Для записи клиент должен явно запросить{' '}
          <code>portal.read portal.write</code>, а политика регистрации Портала должна разрешать запись. Действия с
          каждым объектом также ограничены правами вашего аккаунта.
        </li>
      </ol>
      <p>
        Токен доступа на чтение действует до 24 часов, с правом записи — до одного часа. При динамической регистрации с{' '}
        <code>authorization_code</code> и <code>refresh_token</code> совместимый клиент может продлевать доступ до 30
        дней с момента авторизации. При обновлении Портал выдаёт новый refresh-токен, и клиент заменяет им прежний.
      </p>
      <p>
        Токены хранит клиент в защищённом хранилище. Токен доступа отправляется MCP-серверу, а refresh-токен — только
        серверу авторизации Портала. Управлять разрешениями можно на странице{' '}
        <a className='text-primary hover:underline' href={`${external_urls.restAPI}/api/agents/oauth/grants`}>
          доступа MCP к Порталу
        </a>
        . Отзыв прекращает доступ и возможность его обновления для выбранного подключения.
      </p>
      <p>
        <TextURL text='Принять участие в разработке' href={external_urls.git_portal} />
      </p>
    </>
  );
}
