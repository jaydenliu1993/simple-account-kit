// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach } from 'vitest';
import { AccountAdminPanel, BookSharingModal, BookTransferModal, LoginPanel } from '@simple-account-kit/react-ui';
import type { AccountPublicProfile, BookWithAccess } from '@simple-account-kit/core';

afterEach(() => cleanup());

const accounts: AccountPublicProfile[] = [
  {
    id: 'a1',
    member_uuid: 'u1',
    username: 'admin',
    display_name: '管理员',
    avatar_color: '#0D9488',
    system_role: 'admin',
    is_default: true,
    public_key: 'pk1',
    auth_updated_at: '2026-12-26',
    created_at: '2026-12-26',
  },
  {
    id: 'a2',
    member_uuid: 'u2',
    username: 'liuzhe',
    display_name: '刘喆',
    avatar_color: '#0EA5E9',
    system_role: 'member',
    is_default: false,
    public_key: 'pk2',
    auth_updated_at: '2026-12-26',
    created_at: '2026-12-26',
  },
];

const sampleBook: BookWithAccess = {
  id: 'b1',
  book_uuid: 'bu1',
  name: '家庭账本',
  owner_account_id: 'a1',
  owner_username: 'admin',
  owner_display_name: '管理员',
  visibility: 'shared',
  is_default: false,
  is_archived: false,
  book_key_b64: 'k1',
  sharing_updated_at: '2026-12-26',
  updated_at: '2026-12-26',
  created_at: '2026-12-26',
  current_role: 'owner',
  can_edit: true,
  can_manage_sharing: true,
  can_transfer: true,
  can_delete: true,
  shared_members: [
    { account_id: 'a1', username: 'admin', display_name: '管理员', avatar_color: '#0D9488', role: 'owner' },
    { account_id: 'a2', username: 'liuzhe', display_name: '刘喆', avatar_color: '#0EA5E9', role: 'viewer' },
  ],
};

describe('simple-account-kit React UI', () => {
  it('LoginPanel allows completely clearing username without bouncing back to admin and respects explicit light theme', async () => {
    const login = vi.fn(async () => ({ ok: true }));
    const { container } = render(
      <LoginPanel appName="SimpleWell" initialUsername="admin" login={login} logout={() => undefined} theme="light" />,
    );
    expect(container.querySelector('.sak-root')?.getAttribute('data-sak-theme')).toBe('light');

    const userInput = screen.getByPlaceholderText('输入账号名') as HTMLInputElement;
    expect(userInput.value).toBe('admin');
    // Clearing to empty MUST stay empty (no auto-repopulating "admin" bug!)
    fireEvent.change(userInput, { target: { value: '' } });
    expect(userInput.value).toBe('');
    fireEvent.change(userInput, { target: { value: 'liuzhe' } });
    fireEvent.change(screen.getByPlaceholderText('请输入密码'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: '登录' }));

    await waitFor(() => expect(login).toHaveBeenCalledWith('liuzhe', '123456'));
  });

  it('BookSharingModal & BookTransferModal & AccountAdminPanel wire actions cleanly', async () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(<BookSharingModal book={sampleBook} accounts={accounts} onSave={onSave} onClose={onClose} theme="light" />);
    fireEvent.change(screen.getByLabelText('liuzhe 权限'), { target: { value: 'editor' } });
    fireEvent.click(screen.getByRole('button', { name: '保存权限' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('b1', 'shared', [{ account_id: 'a2', role: 'editor' }]));

    cleanup();
    const onTransfer = vi.fn();
    render(<BookTransferModal book={sampleBook} accounts={accounts} onTransfer={onTransfer} onClose={onClose} theme="light" />);
    fireEvent.click(screen.getByRole('button', { name: '确认转移' }));
    await waitFor(() => expect(onTransfer).toHaveBeenCalledWith('b1', 'a2', { keepOldOwnerRole: 'editor' }));

    cleanup();
    const createAccount = vi.fn(async () => ({ ok: true }));
    render(
      <AccountAdminPanel
        accounts={accounts}
        currentAccountId="a1"
        createAccount={createAccount}
        updateAccount={async () => ({ ok: true })}
        deleteAccount={async () => ({ ok: true })}
        theme="light"
      />,
    );
    fireEvent.change(screen.getByPlaceholderText('新账号名'), { target: { value: 'dad' } });
    fireEvent.change(screen.getByPlaceholderText('初始密码(>=6位)'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: '新增账号' }));
    await waitFor(() => expect(createAccount).toHaveBeenCalled());
  });
});
