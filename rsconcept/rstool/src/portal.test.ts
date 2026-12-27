import { expect, it, vi } from 'vitest';

import { PortalClient, portalFailure } from './portal';

it('keeps public reads anonymous and resolves a trusted credential for protected requests', async () => {
  const credential = vi.fn(() => 'fixture-token');
  const request = vi.fn<typeof fetch>(async (_url, init) => Response.json({ id: 12,
    authenticated: new Headers(init?.headers).has('Authorization') }));
  const portal = new PortalClient('https://portal.example', { credential, fetch: request });
  expect(await portal.getDetails('schema', 12, { anonymous: true })).toMatchObject({ authenticated: false });
  expect(credential).not.toHaveBeenCalled();
  expect(await portal.getDetails('schema', 12)).toMatchObject({ authenticated: true });
  expect(request.mock.lastCall?.[1]?.redirect).toBe('error');
  expect(credential).toHaveBeenCalledTimes(1);
});

it('reports TLS and rate-limit diagnostics without leaking the remote error content', async () => {
  const request = vi.fn<typeof fetch>();
  request.mockRejectedValueOnce(new Error('private transport details', { cause: { code: 'ERR_TLS_CERT_ALTNAME_INVALID' } }));
  request.mockResolvedValueOnce(new Response('private remote details', { status: 429, headers: { 'Retry-After': '42' } }));
  const portal = new PortalClient('https://portal.example', { fetch: request });
  const tls = await portal.getDetails('schema', 12).catch(portalFailure);
  expect(tls).toMatchObject({ code: 'PORTAL_TLS', nextAction: 'check_portal_tls' });
  expect(JSON.stringify(tls)).not.toContain('private transport');
  const limit = await portal.getDetails('schema', 12).catch(portalFailure);
  expect(limit).toMatchObject({ code: 'PORTAL_RATE_LIMITED', retryAfter: '42' });
  expect(JSON.stringify(limit)).not.toContain('private remote');
});

it('patches one library card with a required revision, preserving explicit false and empty values', async () => {
  const now = '2026-12-01T01:00:00Z';
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ id: 7, time_update: now, cascaded: 2 }));
  const portal = new PortalClient('https://portal.example', { fetch: request, credential: () => 'fixture' });
  const patch = { title: 'Title', alias: '', description: '', owner: 8, visible: false, read_only: true };
  expect(await portal.updateItem(7, now, patch)).toEqual({ id: 7, time_update: now, cascaded: 2 });
  expect(request).toHaveBeenCalledWith('https://portal.example/api/agents/library/7',
    expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ expected_time_update: now, ...patch }) }));
  for (const invalid of [{}, { owner: -1 }, { key: 'x' }, { title: ' ' }, { visible: 'false' }, { read_only: 1 }])
    await expect(portal.updateItem(7, now, invalid as unknown as typeof patch)).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
  request.mockResolvedValueOnce(new Response(null, { status: 409 }));
  await expect(portal.updateItem(7, now, patch)).rejects.toThrow('library item changed');
  expect(request).toHaveBeenCalledTimes(2);
});
