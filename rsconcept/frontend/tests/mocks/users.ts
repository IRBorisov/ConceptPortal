import { type Page } from '@playwright/test';

import { type UserInfo, type UserProfile } from '../../src/features/users/backend/types';
import { BACKEND_URL } from './constants';

const dataActiveUsers: UserInfo[] = [
  {
    id: 1,
    first_name: 'Admin',
    last_name: 'Admin'
  },
  {
    id: 2,
    first_name: 'User',
    last_name: 'User'
  }
];

const dataUserProfile: UserProfile = {
  id: 1,
  username: 'admin',
  email: 'admin@example.com',
  first_name: 'Admin',
  last_name: 'Admin'
};

export async function setupUsers(page: Page) {
  await page.route(`${BACKEND_URL}/users/api/active-users`, async route => {
    await route.fulfill({ json: dataActiveUsers });
  });
}

export async function setupUserProfile(page: Page) {
  await page.route(`${BACKEND_URL}/users/api/profile`, async route => {
    await route.fulfill({ json: dataUserProfile });
  });
}
