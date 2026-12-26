import { type CreateApiKeyDTO } from '../src/features/agents';
import { type UserProfile } from '../src/features/users/backend/types';
import { BACKEND_URL } from './mocks/constants';
import { setupUserProfile } from './mocks/users';
import { clickAndWaitForApi, waitForApiResponse } from './navigation';
import { expect, test } from './setup';

const apiKeyWriteQuotas = /300 записей в минуту и 5\s000 записей в час.*50 операций в час/;

test.beforeEach(({ api }) => {
  api.authAdmin();
});

test('profile page saves name and shows success toast', async ({ page }) => {
  let profile: UserProfile = {
    id: 1,
    username: 'admin',
    email: 'admin@example.com',
    first_name: 'Admin',
    last_name: 'Admin'
  };

  await page.route(`${BACKEND_URL}/users/api/profile`, async route => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: profile });
      return;
    }
    if (route.request().method() === 'PATCH') {
      profile = { ...profile, ...(route.request().postDataJSON() as Partial<UserProfile>) };
      await route.fulfill({ json: profile });
      return;
    }
    await route.fallback();
  });

  await page.goto('/profile');

  await page.locator('#first_name').fill('НовоеИмя');
  await Promise.all([
    waitForApiResponse(page, { url: `${BACKEND_URL}/users/api/profile`, method: 'PATCH' }),
    page.getByRole('button', { name: 'Сохранить изменения' }).click()
  ]);

  await expect(page.getByText('Изменения сохранены')).toBeVisible();
  await expect(page.locator('#first_name')).toHaveValue('НовоеИмя');
});

test('profile page shows server error when email is rejected', async ({ page }) => {
  const profile: UserProfile = {
    id: 1,
    username: 'admin',
    email: 'admin@example.com',
    first_name: 'Admin',
    last_name: 'Admin'
  };

  await page.route(`${BACKEND_URL}/users/api/profile`, async route => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: profile });
      return;
    }
    if (route.request().method() === 'PATCH') {
      await route.fulfill({
        status: 400,
        json: { email: 'Этот адрес уже используется' }
      });
      return;
    }
    await route.fallback();
  });

  await page.goto('/profile');

  await page.locator('#email').fill('taken@example.com');
  await clickAndWaitForApi(page, page.getByRole('button', { name: 'Сохранить изменения' }), {
    url: `${BACKEND_URL}/users/api/profile`,
    method: 'PATCH',
    ok: false
  });

  await expect(page.getByText('Этот адрес уже используется.')).toBeVisible();
});

test('profile page shows error when old password is wrong', async ({ page }) => {
  const profile: UserProfile = {
    id: 1,
    username: 'admin',
    email: 'admin@example.com',
    first_name: 'Admin',
    last_name: 'Admin'
  };

  await page.route(`${BACKEND_URL}/users/api/profile`, async route => {
    await route.fulfill({ json: profile });
  });

  await page.route(`${BACKEND_URL}/users/api/change-password`, async route => {
    await route.fulfill({ status: 400, json: { old_password: ['Wrong password.'] } });
  });

  await page.goto('/profile');

  await page.locator('#old_password').fill('wrong');
  await page.locator('#new_password').fill('newpass1');
  await page.locator('#new_password2').fill('newpass1');
  await clickAndWaitForApi(page, page.getByRole('button', { name: 'Установить пароль' }), {
    url: `${BACKEND_URL}/users/api/change-password`,
    method: 'PATCH',
    ok: false
  });

  await expect(page.getByText('Неверный пароль')).toBeVisible();
});

test('profile page redirects to login after successful password change', async ({ page, api }) => {
  const profile: UserProfile = {
    id: 1,
    username: 'admin',
    email: 'admin@example.com',
    first_name: 'Admin',
    last_name: 'Admin'
  };

  await api.setupLogout(page);

  await page.route(`${BACKEND_URL}/users/api/profile`, async route => {
    await route.fulfill({ json: profile });
  });

  await page.route(`${BACKEND_URL}/users/api/change-password`, async route => {
    await route.fulfill({ status: 200, json: {} });
  });

  await page.goto('/profile');

  await page.locator('#old_password').fill('password');
  await page.locator('#new_password').fill('newpass1');
  await page.locator('#new_password2').fill('newpass1');
  await page.getByRole('button', { name: 'Установить пароль' }).click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: 'Войти', exact: true })).toBeVisible();
});

test('regular users cannot select unlimited requests', async ({ page, api }) => {
  api.authUser();
  await setupUserProfile(page);
  await page.route(`${BACKEND_URL}/api/agents/keys`, async route => {
    await route.fulfill({ json: [] });
  });
  await page.goto('/profile');
  await page.getByRole('tab', { name: 'API-ключи' }).click();
  await expect(page.getByLabel('Название ключа')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Без лимита запросов' })).toHaveCount(0);
});

test('profile creates API keys with cumulative access levels', async ({ page }) => {
  await setupUserProfile(page);
  const keysUrl = `${BACKEND_URL}/api/agents/keys`;
  await page.route(keysUrl, async route => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 201,
        json: {
          id: 1,
          prefix: 'test-key',
          secret: 'synthetic-key',
          created_at: '2026-01-01T00:00:00Z',
          ...(route.request().postDataJSON() as CreateApiKeyDTO)
        }
      });
      return;
    }
    await route.fulfill({ json: [] });
  });

  await page.goto('/profile');
  await page.getByRole('tab', { name: 'API-ключи' }).click();
  const accessLevel = page.getByRole('combobox', { name: 'Уровень доступа' });
  await expect(accessLevel).toContainText('Только чтение');
  const expiry = page.getByRole('combobox', { name: 'Срок действия' });
  await expect(expiry).toContainText('90 дней');
  await expiry.click();
  await expect(page.getByRole('option')).toHaveText(['7 дней', '30 дней', '90 дней', 'Бессрочно']);
  await page.getByRole('option', { name: '7 дней' }).click();
  await expect(expiry).toContainText('7 дней');
  const limits = page.getByText(apiKeyWriteQuotas);
  await expect(limits).toBeHidden();
  const accessHelp = page.getByRole('button', { name: 'О правах и лимитах API-ключа' });
  await accessHelp.focus();
  await expect(limits).toBeVisible();
  await expect(accessHelp).toHaveAccessibleDescription(apiKeyWriteQuotas);
  await page.keyboard.press('Escape');
  await expect(limits).toBeHidden();
  await accessHelp.click();
  const help = page.getByRole('dialog', { name: 'О правах и лимитах API-ключа' });
  await expect(help).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  await expect(accessHelp).toBeFocused();
  await expect(limits).toBeHidden();

  const unlimited = page.getByRole('checkbox', { name: 'Без лимита запросов' });
  await expect(unlimited).not.toBeChecked();
  async function createKey(label: string) {
    await page.getByLabel('Название ключа').fill(label);
    const request = page.waitForRequest(candidate => candidate.url() === keysUrl && candidate.method() === 'POST');
    await page.getByRole('button', { name: 'Создать API-ключ' }).click();
    const payload = (await request).postDataJSON() as CreateApiKeyDTO;
    await expect(page.getByLabel('Название ключа')).toHaveValue('');
    await expect(accessLevel).toContainText('Только чтение');
    await expect(page.getByText('synthetic-key')).toBeVisible();
    await page.locator('main').getByRole('button', { name: 'Закрыть', exact: true }).click();
    await expect(unlimited).not.toBeChecked();
    return payload;
  }

  const read = await createKey('Key read');
  expect(read).toMatchObject({ label: 'Key read', scopes: ['read'] });
  expect(read.unlimited_requests).toBeUndefined();
  expect(Math.round((Date.parse(read.expires_at!) - Date.now()) / 86400000)).toBe(7);

  await accessLevel.click();
  await expect(page.getByRole('option')).toHaveText(['Только чтение', 'Чтение и запись']);
  await page.getByRole('option', { name: 'Чтение и запись' }).click();
  await expiry.click();
  await page.getByRole('option', { name: 'Бессрочно' }).click();
  await unlimited.check();
  const write = await createKey('Key write');
  expect(write).toMatchObject({
    label: 'Key write',
    scopes: ['read', 'write'],
    unlimited_requests: true,
    expires_at: null
  });
});

test('API keys keep long names and revocation accessible on a narrow screen', async ({ page }) => {
  await setupUserProfile(page);
  const url = `${BACKEND_URL}/api/agents/keys`;
  const label = 'integration-'.repeat(8);
  let revoked = false;
  await page.route(url, async route => {
    await route.fulfill({
      json: revoked
        ? []
        : [
            {
              id: 1,
              label,
              prefix: 'test-key',
              created_at: '2026-01-01T00:00:00Z',
              last_used_at: null,
              revoked_at: null,
              expires_at: '2026-01-08T00:00:00Z',
              is_active: false,
              scopes: ['read']
            }
          ]
    });
  });
  await page.route(`${url}/1`, async route => {
    revoked = route.request().method() === 'DELETE';
    await route.fulfill({ status: 204 });
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/profile');
  await page.getByRole('tab', { name: 'API-ключи' }).click();
  await expect(page.getByText('Срок истёк')).toBeVisible();
  const name = page.getByText(label);
  await expect(name).toBeInViewport();
  expect(await name.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const revoke = page.getByRole('button', { name: 'Отозвать' });
  await expect(revoke).toBeInViewport({ ratio: 1 });
  page.once('dialog', dialog => dialog.dismiss());
  await revoke.click();
  await expect(name).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await revoke.click();
  await expect(page.getByText('Пока нет API-ключей')).toBeVisible();
});

test('profile opens API key help when tooltips are hidden', async ({ page }) => {
  await setupUserProfile(page);
  await page.route(`${BACKEND_URL}/api/agents/keys`, async route => {
    await route.fulfill({ json: [] });
  });

  await page.goto('/profile');
  // Simulate the shared tooltip's hidden state without relying on a dev-only store import.
  await page.addStyleTag({ content: '.react-tooltip { display: none !important; }' });
  await page.getByRole('tab', { name: 'API-ключи' }).click();
  const helpLabel = 'О правах и лимитах API-ключа';
  const helpButton = page.getByRole('button', { name: helpLabel });
  await expect(helpButton).toHaveAttribute('tabindex', '-1');
  const help = page.getByRole('dialog', { name: helpLabel });
  await expect(help).toBeHidden();

  await helpButton.click();
  await expect(help.getByText(/Доступ к каждому объекту/)).toBeVisible();
  await expect(help.getByText(apiKeyWriteQuotas)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  await expect(helpButton).toBeFocused();
});

test('profile tabs stay centered without shifting the page', { tag: '@cross-browser' }, async ({ page }) => {
  const profile: UserProfile = {
    id: 1,
    username: 'admin',
    email: 'admin@example.com',
    first_name: 'Admin',
    last_name: 'Admin'
  };

  await page.route(`${BACKEND_URL}/users/api/profile`, async route => {
    await route.fulfill({ json: profile });
  });
  await page.route(`${BACKEND_URL}/api/agents/keys`, async route => {
    await route.fulfill({ json: [] });
  });
  await page.route(`${BACKEND_URL}/api/agents/logs**`, async route => {
    await route.fulfill({
      json: {
        count: 51,
        results: Array.from(
          { length: new URL(route.request().url()).searchParams.get('offset') === '50' ? 1 : 50 },
          (_, id) => ({
            id,
            api_key: 1,
            key_label: 'local',
            key_prefix: 'abcd',
            action: 'rsform.update',
            item_id: 12,
            item_alias: 'S1',
            item_title: 'Schema title that is long enough to widen a shrink-wrapped page',
            status_code: 200,
            summary: 'updated constituent definition',
            request_text: 'X1 := ' + 'very-long-token '.repeat(40),
            created_at: '2026-01-01T00:00:00Z'
          })
        )
      }
    });
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/profile');
  await expect(page.getByRole('tab', { name: 'Аккаунт' })).toBeVisible();
  // The tablist is `w-fit` and centered: a late web-font swap changes its width and left edge.
  await page.evaluate(() => document.fonts.ready);

  async function tabMetrics() {
    return page.evaluate(() => {
      const list = document.querySelector('[role="tablist"]');
      if (!(list instanceof HTMLElement)) {
        throw new Error('tablist missing');
      }
      const rect = list.getBoundingClientRect();
      const main = document.querySelector('main');
      const scroller = main?.parentElement;
      return {
        left: rect.left,
        center: rect.left + rect.width / 2,
        mainScroll: main instanceof HTMLElement ? main.scrollTop : 0,
        overflowX: scroller instanceof HTMLElement ? scroller.scrollWidth > scroller.clientWidth + 1 : false
      };
    });
  }

  const account = await tabMetrics();
  expect(Math.abs(account.center - 640)).toBeLessThan(2);
  expect(account.overflowX).toBe(false);

  await page.getByRole('tab', { name: 'API-ключи' }).click();
  await expect(page.getByRole('heading', { name: 'Ваши ключи' })).toBeVisible();
  const keys = await tabMetrics();

  await page.getByRole('tab', { name: 'Действия агентов' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  const activity = await tabMetrics();

  expect(Math.abs(keys.left - account.left)).toBeLessThan(1);
  expect(Math.abs(activity.left - account.left)).toBeLessThan(1);
  expect(keys.mainScroll).toBe(0);
  expect(activity.mainScroll).toBe(0);
  expect(keys.overflowX).toBe(false);
  expect(activity.overflowX).toBe(false);

  const next = page.getByRole('button', { name: 'Следующая страница' });
  const tabs = await page.getByRole('tablist').boundingBox();
  const arrow = await next.boundingBox();
  expect(arrow!.x).toBeGreaterThan(tabs!.x + tabs!.width);
  expect(Math.abs(arrow!.y - tabs!.y)).toBeLessThan(4);
  await next.click();
  await expect(page.getByText('51–51 из 51')).toBeVisible();
  await expect(next).toBeDisabled();

  await page.setViewportSize({ width: 360, height: 640 });
  await page.getByText('Текст запроса').click();
  await expect(page.getByText(/^X1 :=/)).toBeVisible();
  expect(await page.getByRole('table').evaluate(table => table.scrollWidth <= table.clientWidth)).toBe(true);
});
