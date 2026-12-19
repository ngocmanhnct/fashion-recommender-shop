import mongoose, { Schema } from 'mongoose';

/** Địa chỉ trong sổ địa chỉ (collection address). */
export interface Address {
  _id: number;
  accountId: number;
  recipientName: string;
  phone: string;
  addressDetail: string;
  isDefault: boolean;
  createdAt: Date;
}

const schema = new Schema<Address>(
  {
    _id: { type: Number, required: true },
    accountId: { type: Number, required: true },
    recipientName: { type: String, required: true },
    phone: { type: String, required: true },
    addressDetail: { type: String, required: true },
    isDefault: { type: Boolean, default: false },
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);
schema.index({ accountId: 1, isDefault: -1, _id: -1 });

export const AddressModel = mongoose.model<Address>('Address', schema, 'address');
