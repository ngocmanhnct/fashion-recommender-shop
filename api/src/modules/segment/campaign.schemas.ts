import { z } from 'zod';
import { voucherSchema } from '../voucher/voucher.schemas.js';
import { CAMPAIGN_TARGETS } from './campaign.model.js';

const between = (min: number, max: number, message: string) =>
  z
    .number({ error: message })
    .int({ message })
    .min(min, { message })
    .max(max, { message })
    .nullish();

export const campaignSchema = z.object({
  target: z.enum(CAMPAIGN_TARGETS, { error: 'Chưa chọn đối tượng' }),
  voucher: z.object(voucherSchema.shape, { error: 'Chưa nhập mã' }),
  validDays: between(1, 90, 'Số ngày dùng mã từ 1 đến 90'),
  holdoutPercent: between(0, 50, 'Tỷ lệ giữ lại từ 0 đến 50%'),
  maxRecipients: between(1, 100_000, 'Số khách tối đa từ 1 đến 100.000'),
  grossMarginPercent: between(1, 100, 'Lãi gộp từ 1 đến 100%'),
});
export type CampaignRequest = z.infer<typeof campaignSchema>;
