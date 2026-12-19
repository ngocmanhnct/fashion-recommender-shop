import { nextId } from '../../core/db/counters.js';
import { type Address, AddressModel } from './address.model.js';

/** Truy cập address. */
export const addressRepository = {
  /** Sổ địa chỉ: mặc định trước, rồi thêm gần đây trước. */
  listOf(accountId: number): Promise<Address[]> {
    return AddressModel.find({ accountId })
      .sort({ isDefault: -1, _id: -1 })
      .lean<Address[]>()
      .exec();
  },
  findOwn(id: number, accountId: number): Promise<Address | null> {
    return AddressModel.findOne({ _id: id, accountId }).lean<Address>().exec();
  },
  countOf(accountId: number): Promise<number> {
    return AddressModel.countDocuments({ accountId }).exec();
  },
  async create(data: Omit<Address, '_id'>): Promise<Address> {
    const doc = await AddressModel.create({ _id: await nextId('address'), ...data });
    return doc.toObject();
  },
  update(id: number, fields: Partial<Address>): Promise<Address | null> {
    return AddressModel.findByIdAndUpdate(id, { $set: fields }, { returnDocument: 'after' })
      .lean<Address>()
      .exec();
  },
  async delete(id: number): Promise<void> {
    await AddressModel.deleteOne({ _id: id });
  },
  /** Chỉ địa chỉ id là mặc định trong sổ của tài khoản. */
  async makeDefault(accountId: number, id: number): Promise<void> {
    await AddressModel.updateMany({ accountId, _id: { $ne: id } }, { $set: { isDefault: false } });
    await AddressModel.updateOne({ _id: id }, { $set: { isDefault: true } });
  },
};
