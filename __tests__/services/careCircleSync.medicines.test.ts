/**
 * fetchVaultMedications(): the phone reads the circle's medicines, including
 * the ones a caregiver entered in the portal, to schedule reminders.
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

describe('fetchVaultMedications', () => {
  it('calls the circle medicines endpoint with the auth token and returns the rows', async () => {
    const rows = [{ id: 'm1', name: 'Metformin', timing: ['morning'] }];
    const fetchMock = jest.fn(async () => ({ ok: true, json: async () => ({ data: rows }) }));
    (global as any).fetch = fetchMock;

    const svc = await connected();
    await expect(svc.fetchVaultMedications()).resolves.toEqual(rows);

    const [url, opts] = (fetchMock.mock.calls[0] as unknown) as [string, any];
    expect(url).toBe(`${URL_BASE}/api/care/circles/circle-1/vault/medications?limit=100`);
    expect(opts.headers.Authorization).toBe('Bearer tok-1');
  });

  it('returns null on a server error, so existing reminders are kept', async () => {
    (global as any).fetch = jest.fn(async () => ({ ok: false, status: 403, json: async () => ({}) }));
    const svc = await connected();
    await expect(svc.fetchVaultMedications()).resolves.toBeNull();
  });

  it('returns null when the network fails', async () => {
    (global as any).fetch = jest.fn(async () => { throw new Error('offline'); });
    const svc = await connected();
    await expect(svc.fetchVaultMedications()).resolves.toBeNull();
  });

  it('makes no request when not in a circle', async () => {
    delete asyncStore['@karuna_care_circle_id'];
    const fetchMock = jest.fn();
    (global as any).fetch = fetchMock;
    const svc = await connected();
    await expect(svc.fetchVaultMedications()).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
