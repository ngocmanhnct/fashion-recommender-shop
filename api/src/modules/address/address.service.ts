import { z } from 'zod';
import { withTransaction } from '../../core/db/transaction.js';
import { ConflictError, NotFoundError } from '../../core/http/errors.js';
import { nonBlank } from '../../core/http/schemas.js';
import { nfc } from '../../core/text/normalize.js';
import { now } from '../../core/time/clock.js';
import { accountRepository } from '../auth/account.repository.js';
import { OrderModel } from '../order/order.model.js';
import type { Address } from './address.model.js';
import { addressRepository } from './address.repository.js';

export const MAX_ADDRESSES = 10;

export const addressSchema = z.object({
  recipientName: nonBlank('Tên người nhận không được để trống').refine((v) => v.length <= 255, {
    message: 'Tên người nhận tối đa 255 ký tự',
  }),
  phone: nonBlank('Số điện thoại không được để trống').refine((v) => /^0\d{9,10}$/.test(v), {
    message: 'Số điện thoại gồm 10 hoặc 11 chữ số và bắt đầu bằng 0',
  }),
  addressDetail: nonBlank('Địa chỉ không được để trống').refine((v) => v.length <= 500, {
    message: 'Địa chỉ tối đa 500 ký tự',
  }),
  isDefault: z.boolean({ error: 'Chưa chọn có đặt làm địa chỉ mặc định không' }),
});
export type AddressRequest = z.infer<typeof addressSchema>;

export const toAddressResponse = (a: Address) => ({
  id: a._id,
  recipientName: a.recipientName,
  phone: a.phone,
  addressDetail: a.addressDetail,
  isDefault: a.isDefault,
});

/** Bỏ khoảng trắng thừa, gộp khoảng trắng liên tiếp, NFC. */
const clean = (text: string) => nfc(text.trim().replace(/\s+/g, ' '));

async function lockAccount(accountId: number) {
  if (!(await accountRepository.lock(accountId)))
    throw new NotFoundError('Không tìm thấy tài khoản');
}

async function findOwn(accountId: number, id: number): Promise<Address> {
  const a = await addressRepository.findOwn(id, accountId);
  if (!a) throw new NotFoundError('Không tìm thấy địa chỉ');
  return a;
}

/** Sổ địa chỉ: tối đa 10, luôn đúng 1 địa chỉ mặc định. */
export const addressService = {
  async list(accountId: number) {
    return (await addressRepository.listOf(accountId)).map(toAddressResponse);
  },

  create(accountId: number, r: AddressRequest) {
    return withTransaction(async () => {
      await lockAccount(accountId);
      const count = await addressRepository.countOf(accountId);
      if (count >= MAX_ADDRESSES) {
        throw new ConflictError(
          `Sổ địa chỉ tối đa ${MAX_ADDRESSES} địa chỉ, hãy xóa bớt trước khi thêm`
        );
      }
      let address = await addressRepository.create({
        accountId,
        recipientName: clean(r.recipientName),
        phone: r.phone,
        addressDetail: clean(r.addressDetail),
        isDefault: false,
        createdAt: now(),
      });
      if (count === 0 || r.isDefault) {
        await addressRepository.makeDefault(accountId, address._id);
        address = { ...address, isDefault: true };
      }
      return toAddressResponse(address);
    });
  },

  update(accountId: number, id: number, r: AddressRequest) {
    return withTransaction(async () => {
      await lockAccount(accountId);
      await findOwn(accountId, id);
      await addressRepository.update(id, {
        recipientName: clean(r.recipientName),
        phone: r.phone,
        addressDetail: clean(r.addressDetail),
      });
      if (r.isDefault) await addressRepository.makeDefault(accountId, id);
      return toAddressResponse((await addressRepository.findOwn(id, accountId))!);
    });
  },

  /** Xóa địa chỉ; đơn cũ giữ bản sao (BR-29), xóa địa chỉ mặc định thì địa chỉ mới nhất thành mặc định. */
  delete(accountId: number, id: number) {
    return withTransaction(async () => {
      await lockAccount(accountId);
      const address = await findOwn(accountId, id);
      await OrderModel.updateMany({ addressId: id }, { $set: { addressId: null } });
      await addressRepository.delete(id);
      if (address.isDefault) {
        const next = (await addressRepository.listOf(accountId))[0];
        if (next) await addressRepository.makeDefault(accountId, next._id);
      }
    });
  },
};
