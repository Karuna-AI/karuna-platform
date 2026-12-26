/**
 * pushDoses(): the phone sends dose records to POST /circles/:id/adherence.
 */

const asyncStore: Record<string, string> = {
  '@karuna_care_circle_id': 'circle-1',
};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => (k in asyncStore ? asyncStore[k] : null)),
    setItem: jest.fn(async (k: string, v: string) => { asyncStore[k] = v; }),
    removeItem: jest.fn(async (k: string) => { delete asyncStore[k]; }),
    multiRemove: jest.fn(async (ks: string[]) => { ks.forEach((k) => delete asyncStore[k]); }),
  },
}));

jest.mock('../../src/services/secureStorage', () => ({
  secureStorageService: {
    storeCaregiverToken: jest.fn(async () => ({ success: true })),
    getCaregiverToken: jest.fn(async () => ({ success: true, token: 'tok-1' })),
  },
}));

jest.mock('../../src/services/vault', () => ({
  vaultService: new Proxy({}, { get: () => jest.fn(async () => ({})) }),
}));

import { CareCircleSyncService } from '../../src/services/careCircleSync';

const URL_BASE = 'http://localhost:3021';

async function connected(): Promise<CareCircleSyncService> {
  const svc = new CareCircleSyncService();
  await svc.initialize(URL_BASE);
  return svc;
}

describe('pushDoses', () => {
  it('posts the doses to the adherence endpoint with the auth token', async () => {
    const fetchMock = jest.fn(async () => ({ ok: true, json: async () => ({ success: true }) }));
    (global as any).fetch = fetchMock;
    const svc = await connected();
    const doses = [{ medicationId: 'm1', scheduledTime: '2026-12-26T08:00:00+05:30', status: 'taken' }];

    await expect(svc.pushDoses(doses)).resolves.toBe(true);
    const [url, opts] = (fetchMock.mock.calls[0] as unknown) as [string, any];
    expect(url).toBe(`${URL_BASE}/api/care/circles/circle-1/adherence`);
    expect(opts.method).toBe('POST');
    expect(opts.headers.Authorization).toBe('Bearer tok-1');
    expect(JSON.parse(opts.body)).toEqual({ doses });
  });

  it('returns false on a server error or a network failure', async () => {
    (global as any).fetch = jest.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }));
    const svc = await connected();
    await expect(svc.pushDoses([])).resolves.toBe(false);
    (global as any).fetch = jest.fn(async () => { throw new Error('offline'); });
    await expect(svc.pushDoses([])).resolves.toBe(false);
  });

  it('makes no request when not in a circle', async () => {
    delete asyncStore['@karuna_care_circle_id'];
    const fetchMock = jest.fn();
    (global as any).fetch = fetchMock;
    const svc = await connected();
    await expect(svc.pushDoses([])).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
