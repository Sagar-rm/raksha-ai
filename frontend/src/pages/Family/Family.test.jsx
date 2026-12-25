import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import Family from './Family';

// Mock the family service layer so the real component never hits the network.
// The component under test (Family) is NOT mocked — only its API boundary is.
vi.mock('../../services/familyService', () => ({
  fetchMyFamily: vi.fn(),
  createFamilyGroup: vi.fn(),
  joinFamilyGroup: vi.fn(),
  fetchFamilyGroup: vi.fn(),
  leaveFamilyGroup: vi.fn(),
  removeFamilyMember: vi.fn(),
  submitCheckIn: vi.fn(),
  transferOwnership: vi.fn(),
  deleteFamilyGroup: vi.fn(),
  fetchMessages: vi.fn(() => Promise.resolve([])),
  sendMessage: vi.fn(),
}));

import {
  fetchMyFamily,
  createFamilyGroup,
  fetchFamilyGroup,
  submitCheckIn,
  sendMessage,
} from '../../services/familyService';

const setStore = (state) => useAppStore.setState(state, true);
Element.prototype.scrollIntoView = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  // Authenticated citizen, not yet in a family.
  setStore({
    user: { id: 1, name: 'Citizen User', role: 'citizen' },
    isAuthenticated: true,
    isAuthLoading: false,
  });
});

afterEach(() => {
  cleanup();
  setStore({ user: null, isAuthenticated: false, isAuthLoading: false });
});

const mockClipboard = () => {
  Object.defineProperty(navigator, 'clipboard', {
    writable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
};

describe('Family page (TDZ regression)', () => {
  it('mounts without crashing and renders Create / Join options in setup view', async () => {
    fetchMyFamily.mockResolvedValue({
      is_member: false,
      group: null,
      member: null,
      members: [],
    });

    render(
      <BrowserRouter>
        <Family />
      </BrowserRouter>,
    );

    // No TDZ ReferenceError: the component mounts and renders the setup view.
    await waitFor(() => screen.getByText('Family Safety'), { timeout: 5000 });
    expect(screen.getByText('Create a Group')).toBeInTheDocument();
    expect(screen.getByText('Join a Group')).toBeInTheDocument();
  });

  it('renders the family dashboard when the user is already a member', async () => {
    fetchMyFamily.mockResolvedValue({
      is_member: true,
      group: { id: 10, name: 'The Family', join_code: 'ABCD1234', created_by: 1 },
      member: { id: 1, user_id: 1, name: 'Citizen User', status: 'safe' },
      members: [
        { id: 1, user_id: 1, name: 'Citizen User', status: 'safe' },
        { id: 2, user_id: 2, name: 'Member Two', status: 'safe' },
      ],
    });
    fetchFamilyGroup.mockResolvedValue({
      group: { id: 10, name: 'The Family', join_code: 'ABCD1234', created_by: 1 },
      member: { id: 1, user_id: 1, name: 'Citizen User', status: 'safe' },
      members: [
        { id: 1, user_id: 1, name: 'Citizen User', status: 'safe' },
        { id: 2, user_id: 2, name: 'Member Two', status: 'safe' },
      ],
    });

    render(
      <BrowserRouter>
        <Family />
      </BrowserRouter>,
    );

    await waitFor(() => screen.getByText('The Family'), { timeout: 5000 });
    // Create / Join options must be hidden once in a family.
    expect(screen.queryByText('Create a Group')).not.toBeInTheDocument();
    expect(screen.queryByText('Join a Group')).not.toBeInTheDocument();
    expect(screen.getByText('Family Members (2)')).toBeInTheDocument();
    expect(screen.getByText('Citizen User')).toBeInTheDocument();
    expect(screen.getByText('Member Two')).toBeInTheDocument();
  });

  it('creates a family and transitions to the group dashboard', async () => {
    fetchMyFamily.mockResolvedValue({
      is_member: false,
      group: null,
      member: null,
      members: [],
    });
    const created = {
      id: 20,
      name: 'New Family',
      join_code: 'WXYZ9876',
      created_by: 1,
      members: [{ id: 1, user_id: 1, name: 'Citizen User', status: 'safe' }],
    };
    createFamilyGroup.mockResolvedValue(created);
    fetchFamilyGroup.mockResolvedValue({
      group: created,
      member: created.members[0],
      members: created.members,
    });

    render(
      <BrowserRouter>
        <Family />
      </BrowserRouter>,
    );

    await waitFor(() => screen.getByText('Create a Group'), { timeout: 5000 });
    fireEvent.change(screen.getByLabelText('Group name'), {
      target: { value: 'New Family' },
    });
    fireEvent.click(screen.getByText('Create Group'));

    await waitFor(() => screen.getByText('New Family'), { timeout: 5000 });
    expect(createFamilyGroup).toHaveBeenCalled();
    // Setup options hidden after creation.
    expect(screen.queryByText('Create a Group')).not.toBeInTheDocument();
  });

  it('copies the group code to the clipboard', async () => {
    mockClipboard();
    fetchMyFamily.mockResolvedValue({
      is_member: true,
      group: { id: 10, name: 'The Family', join_code: 'ABCD1234', created_by: 1 },
      member: { id: 1, user_id: 1, name: 'Citizen User', status: 'safe' },
      members: [{ id: 1, user_id: 1, name: 'Citizen User', status: 'safe' }],
    });

    render(
      <BrowserRouter>
        <Family />
      </BrowserRouter>,
    );

    await waitFor(() => screen.getByText('Group code:'), { timeout: 5000 });
    fireEvent.click(screen.getByTitle('Copy code'));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('ABCD1234');
  });
});

describe('Family chat and location consent', () => {
  const membership = {
    is_member: true,
    group: { id: 10, name: 'The Family', join_code: 'ABCD1234', created_by: 1 },
    member: { id: 1, user_id: 1, name: 'Citizen User', status: 'safe', location_sharing_consent: true, lat: 26.14, lng: 91.74 },
    members: [
      { id: 1, user_id: 1, name: 'Citizen User', status: 'safe', location_sharing_consent: true, lat: 26.14, lng: 91.74 },
      { id: 2, user_id: 2, name: 'Member Two', status: 'safe', location_sharing_consent: false },
    ],
  };

  it('loads server messages and sends a new chat message', async () => {
    fetchMyFamily.mockResolvedValue(membership);
    const { fetchMessages } = await import('../../services/familyService');
    fetchMessages.mockResolvedValue([{ id: 7, sender_id: 2, sender_name: 'Member Two', message: 'Reached shelter', created_at: new Date().toISOString() }]);
    sendMessage.mockResolvedValue({ id: 8, sender_id: 1, sender_name: 'Citizen User', message: 'On my way', created_at: new Date().toISOString() });
    render(<BrowserRouter><Family /></BrowserRouter>);
    await waitFor(() => screen.getByText('Reached shelter'));
    fireEvent.change(screen.getByPlaceholderText(/Type a message/), { target: { value: 'On my way' } });
    fireEvent.click(screen.getByText('Send'));
    await waitFor(() => screen.getByText('On my way'));
    expect(sendMessage).toHaveBeenCalledWith(10, 'On my way');
  });

  it('revokes location sharing via explicit check-in update', async () => {
    fetchMyFamily.mockResolvedValueOnce(membership);
    const revoked = {
      ...membership,
      member: { ...membership.member, location_sharing_consent: false, lat: null, lng: null },
      members: [
        { ...membership.members[0], location_sharing_consent: false, lat: null, lng: null },
        membership.members[1],
      ],
    };
    fetchMyFamily.mockResolvedValueOnce(revoked);
    submitCheckIn.mockResolvedValue({ success: true });
    render(<BrowserRouter><Family /></BrowserRouter>);
    await waitFor(() => screen.getByText('Revoke Location'));
    fireEvent.click(screen.getByText('Revoke Location'));
    await waitFor(() => expect(submitCheckIn).toHaveBeenCalledWith({
      group_id: 10, member_id: 1, status: 'safe',
      share_location: false, location_sharing_consent: false,
    }));
    await waitFor(() => expect(screen.queryByText('Revoke Location')).not.toBeInTheDocument());
  });
});
