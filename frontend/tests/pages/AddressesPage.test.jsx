import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AddressesPage from '../../src/pages/AddressesPage';
import * as addressApi from '../../src/services/addressApi';
import { answerConfirm } from '../confirmDialog';
import { renderWithContext } from '../renderWithContext';

vi.mock('../../src/services/addressApi');

const ADDRESS = {
  id: 2,
  recipientName: 'Khách Thử',
  phone: '0901234567',
  addressDetail: 'Thủ Đức',
  isDefault: false,
};

const click = (name) => userEvent.click(screen.getByRole('button', { name }));

describe('AddressesPage', () => {
  beforeEach(() => {
    vi.mocked(addressApi.listAddresses).mockResolvedValue([ADDRESS]);
    vi.mocked(addressApi.createAddress).mockResolvedValue(ADDRESS);
    vi.mocked(addressApi.updateAddress).mockResolvedValue(ADDRESS);
    vi.mocked(addressApi.deleteAddress).mockResolvedValue();
  });

  it('thêm, sửa, đặt mặc định, xóa địa chỉ xong thì đều có thông báo', async () => {
    renderWithContext(<AddressesPage />, { path: '/addresses' });
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa' }));
    await click('Lưu thay đổi');
    expect(await screen.findByRole('status')).toHaveTextContent('Đã lưu địa chỉ');

    await click('Đặt làm mặc định');
    expect(addressApi.updateAddress).toHaveBeenLastCalledWith(2, { ...ADDRESS, isDefault: true });
    expect(await screen.findByText('Đã đổi địa chỉ mặc định')).toBeInTheDocument();

    await click('+ Thêm địa chỉ');
    await userEvent.type(screen.getByLabelText('Tên người nhận'), 'An');
    await click('Thêm địa chỉ');
    expect(await screen.findByText('Đã thêm địa chỉ')).toBeInTheDocument();

    await click('Xóa');
    await answerConfirm('Xóa');
    expect(addressApi.deleteAddress).toHaveBeenCalledWith(2);
    expect(await screen.findByText('Đã xóa địa chỉ')).toBeInTheDocument();
  });

  it('xóa lỗi thì hiện lỗi, không báo thành công', async () => {
    vi.mocked(addressApi.deleteAddress).mockRejectedValue({
      response: { data: { detail: 'Lỗi máy chủ' } },
    });
    renderWithContext(<AddressesPage />, { path: '/addresses' });
    await userEvent.click(await screen.findByRole('button', { name: 'Xóa' }));
    await answerConfirm('Xóa');
    expect(await screen.findByRole('alert')).toHaveTextContent('Lỗi máy chủ');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
