import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import * as citizen from './sosService';
import * as responder from './rescueService';

vi.mock('./api', () => ({ api: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }));

describe('SOS incident paths', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: {} });
    api.put.mockResolvedValue({ data: {} });
  });

  it('uses the returned display id unchanged at the call site for every incident operation', async () => {
    api.post.mockResolvedValueOnce({ data: { id: 'sos-127', status: 'active' } });
    const incident = await citizen.sendSOS({ lat: 26, lng: 91 });
    await citizen.fetchSOSDetails(incident.id);
    await citizen.fetchSOSTeam(incident.id);
    await citizen.updateSOSLocation(incident.id, { lat: 27, lng: 90 });
    await responder.claimSOS(incident.id);
    await responder.acknowledgeSOS(incident.id);
    await responder.assignSOS(incident.id, 8);
    await responder.updateSOSStatus(incident.id, 'resolved');
    await citizen.updateSOSStatus(incident.id, 'failed', 'unreachable');
    await citizen.cancelSOS(incident.id);

    expect(incident.id).toBe('sos-127');
    expect(api.get.mock.calls).toEqual([['/api/sos/127'], ['/api/sos/127/team']]);
    expect(api.put.mock.calls).toEqual([
      ['/api/sos/127/location', { lat: 27, lng: 90 }],
      ['/api/sos/127/claim'],
      ['/api/sos/127/acknowledge'],
      ['/api/sos/127/assign', { team_id: 8 }],
      ['/api/sos/127/status', { status: 'resolved' }],
      ['/api/sos/127/status', { status: 'failed', failure_reason: 'unreachable' }],
      ['/api/sos/127/status', { status: 'cancelled' }],
    ]);
  });

  it('keeps legacy numeric and decimal-string ids compatible', async () => {
    await responder.claimSOS(42);
    await citizen.fetchSOSTeam('42');
    expect(api.put).toHaveBeenCalledWith('/api/sos/42/claim');
    expect(api.get).toHaveBeenCalledWith('/api/sos/42/team');
  });

  it('rejects malformed or unsafe ids before HTTP dispatch', async () => {
    for (const id of [null, undefined, '', false, {}, [1], 0, -1, 1.5, Infinity, NaN,
      'sos-', 'sos-0', 'sos--2', 'sos-1/claim', 'sos-1?x', ' 1', '1e3',
      'sos-sos-2', 'sos-1.5', '9007199254740992', Number.MAX_SAFE_INTEGER + 1]) {
      await expect(responder.claimSOS(id)).rejects.toThrow('Invalid SOS identifier');
      await expect(citizen.cancelSOS(id)).rejects.toThrow('Invalid SOS identifier');
      await expect(citizen.fetchSOSDetails(id)).rejects.toThrow('Invalid SOS identifier');
    }
    expect(api.get).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalled();
  });
});
