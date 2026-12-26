// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach } from 'vitest';
import {
  AccountAdminPanel,
  AccountCenterPanel,
  AccountSecurityPanel,
  BookSharingModal,
  BookTransferModal,
  LoginPanel,
} from '@simple-account-kit/react-ui';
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
    const updateAccount = vi.fn(async () => ({ ok: true }));
    render(
      <AccountAdminPanel
        accounts={accounts}
        currentAccountId="a1"
        createAccount={createAccount}
        updateAccount={updateAccount}
        deleteAccount={async () => ({ ok: true })}
        theme="light"
      />,
    );

    // Inline full-member editor: edit liuzhe display name, color swatch, and reset password with mismatch validation
    const editButtons = screen.getAllByRole('button', { name: '编辑 / 改密' });
    fireEvent.click(editButtons[1]); // liuzhe
    fireEvent.change(screen.getByLabelText('编辑显示昵称'), { target: { value: '刘喆-升级版' } });
    fireEvent.click(screen.getByLabelText('选择颜色 #6366F1'));
    fireEvent.change(screen.getByPlaceholderText('留空则不修改密码'), { target: { value: 'NewPass#9' } });
    fireEvent.change(screen.getByPlaceholderText('再次输入新密码'), { target: { value: 'Mismatch#0' } });
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
    expect(screen.getByRole('alert').textContent).toContain('不一致');
    expect(updateAccount).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText('再次输入新密码'), { target: { value: 'NewPass#9' } });
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
    await waitFor(() =>
      expect(updateAccount).toHaveBeenCalledWith({
        account_id: 'a2',
        username: 'liuzhe',
        display_name: '刘喆-升级版',
        avatar_color: '#6366F1',
        system_role: 'member',
        new_password: 'NewPass#9',
      }),
    );

    // Create new member
    fireEvent.change(screen.getByPlaceholderText('新账号名'), { target: { value: 'dad' } });
    fireEvent.change(screen.getByPlaceholderText('初始密码(>=6位)'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: '新增账号' }));
    await waitFor(() => expect(createAccount).toHaveBeenCalled());
  });

  it('AccountSecurityPanel supports self-service password change, deletion protection on default admin, and local reset', async () => {
    const changePassword = vi.fn(async () => ({ ok: true }));
    const deleteSelfAccount = vi.fn(async () => ({ ok: true }));
    const resetLocalState = vi.fn(async () => ({ ok: true }));

    // Default admin sees deletion protection notice
    render(
      <AccountSecurityPanel
        account={accounts[0]}
        changePassword={changePassword}
        deleteSelfAccount={deleteSelfAccount}
        resetLocalState={resetLocalState}
        theme="light"
      />,
    );
    expect(screen.getByText(/默认管理员账号受系统保护/)).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('输入当前密码'), { target: { value: 'OldPass#1' } });
    fireEvent.change(screen.getByPlaceholderText('输入新密码'), { target: { value: 'NewPass#2' } });
    fireEvent.change(screen.getByPlaceholderText('再次输入新密码'), { target: { value: 'Wrong#3' } });
    fireEvent.click(screen.getByRole('button', { name: '确认修改密码' }));
    expect(screen.getByRole('alert').textContent).toContain('不一致');
    expect(changePassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText('再次输入新密码'), { target: { value: 'NewPass#2' } });
    fireEvent.click(screen.getByRole('button', { name: '确认修改密码' }));
    await waitFor(() => expect(changePassword).toHaveBeenCalledWith('OldPass#1', 'NewPass#2'));

    // Normal member can self-delete with password confirmation & run factory reset
    cleanup();
    render(
      <AccountSecurityPanel
        account={accounts[1]}
        changePassword={changePassword}
        deleteSelfAccount={deleteSelfAccount}
        resetLocalState={resetLocalState}
        theme="light"
      />,
    );
    fireEvent.change(screen.getByPlaceholderText('输入当前密码以确认注销'), { target: { value: 'MyPass#1' } });
    fireEvent.click(screen.getByRole('button', { name: '确认注销账号' }));
    await waitFor(() => expect(deleteSelfAccount).toHaveBeenCalledWith('MyPass#1'));

    fireEvent.change(screen.getByPlaceholderText('输入 RESET 或 初始化 以确认'), { target: { value: '初始化' } });
    fireEvent.click(screen.getByRole('button', { name: '执行本机初始化' }));
    await waitFor(() => expect(resetLocalState).toHaveBeenCalledWith('初始化'));
  });

  it('LoginPanel unifies login, register, password/factory reset, quick-select chips & device pairing CTA, and AccountCenterPanel isolates admin tabs', async () => {
    const login = vi.fn(async () => ({ ok: true }));
    const register = vi.fn(async () => ({ ok: true }));
    const resetLocalPassword = vi.fn(async () => ({ ok: true, message: '密码已重置' }));
    const resetLocalState = vi.fn(async () => ({ ok: true, message: '已初始化' }));
    const onPair = vi.fn();
    render(
      <LoginPanel
        appName="简账 Ledger"
        subtitle="多账本智能记账"
        accounts={accounts}
        minPasswordLength={4}
        login={login}
        register={register}
        resetLocalPassword={resetLocalPassword}
        resetLocalState={resetLocalState}
        logout={() => undefined}
        onOpenDevicePair={onPair}
        theme="light"
      />,
    );
    // 1. Login quick-select chip + unified pairing button
    fireEvent.click(screen.getByRole('button', { name: /刘喆 \(liuzhe\)/ }));
    expect((screen.getByPlaceholderText('输入账号名') as HTMLInputElement).value).toBe('liuzhe');
    fireEvent.click(screen.getByRole('button', { name: /新设备首次登录/ }));
    expect(onPair).toHaveBeenCalledTimes(1);

    // 2. Register tab with password confirmation mismatch guard + valid register
    fireEvent.click(screen.getByRole('tab', { name: '注册新账号' }));
    fireEvent.change(screen.getByPlaceholderText('输入账号名'), { target: { value: 'mom' } });
    fireEvent.change(screen.getByPlaceholderText('请设置至少 4 位密码'), { target: { value: '8888' } });
    fireEvent.change(screen.getByPlaceholderText('请再次输入密码以防误输'), { target: { value: '9999' } });
    fireEvent.click(screen.getByRole('button', { name: '注册并登录' }));
    expect(screen.getByRole('alert').textContent).toContain('不一致');
    expect(register).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText('请再次输入密码以防误输'), { target: { value: '8888' } });
    fireEvent.click(screen.getByRole('button', { name: '注册并登录' }));
    await waitFor(() => expect(register).toHaveBeenCalledWith({ username: 'mom', password: '8888', display_name: undefined }));

    // 3. Reset tab (admin_auth + factory_reset)
    fireEvent.click(screen.getByRole('tab', { name: '忘记 / 重置' }));
    fireEvent.click(screen.getByRole('button', { name: /刘喆 \(liuzhe\)/ }));
    fireEvent.change(screen.getByPlaceholderText('输入管理员当前密码'), { target: { value: 'admin123' } });
    fireEvent.change(screen.getByPlaceholderText('请设置至少 4 位密码'), { target: { value: '6666' } });
    fireEvent.change(screen.getByPlaceholderText('请再次输入密码以防误输'), { target: { value: '6666' } });
    fireEvent.click(screen.getByRole('button', { name: '确认重置密码' }));
    await waitFor(() =>
      expect(resetLocalPassword).toHaveBeenCalledWith({
        username: 'liuzhe',
        new_password: '6666',
        mode: 'admin_auth',
        admin_password: 'admin123',
        confirm_phrase: undefined,
      }),
    );

    cleanup();
    // 4. AccountCenterPanel: admin sees both security & members tabs; non-admin sees isolation notice only
    const adminActions = {
      createAccount: vi.fn(async () => ({ ok: true })),
      updateAccount: vi.fn(async () => ({ ok: true })),
      deleteAccount: vi.fn(async () => ({ ok: true })),
    };
    render(
      <AccountCenterPanel
        account={accounts[0]}
        accounts={accounts}
        changePassword={async () => ({ ok: true })}
        adminActions={adminActions}
        theme="light"
      />,
    );
    expect(screen.getByRole('tab', { name: /协作成员管理 \(2\)/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /协作成员管理/ }));
    expect(screen.getByText('管理员账号总控')).toBeTruthy();

    cleanup();
    render(
      <AccountCenterPanel
        account={accounts[1]}
        accounts={accounts}
        changePassword={async () => ({ ok: true })}
        adminActions={adminActions}
        theme="light"
      />,
    );
    expect(screen.queryByRole('tab', { name: /协作成员管理/ })).toBeNull();
    expect(screen.getByText(/权限隔离保护/)).toBeTruthy();
  });
});
