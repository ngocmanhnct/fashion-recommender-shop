import { describe, expect, it } from 'vitest';
import { nextId } from '../../src/core/db/counters.js';
import { afterCommit, beforeCommit, withTransaction } from '../../src/core/db/transaction.js';
import { CategoryModel } from '../../src/modules/catalog/catalog.model.js';
import { taxonomyService } from '../../src/modules/catalog/taxonomy.service.js';
import { VoucherModel } from '../../src/modules/voucher/voucher.model.js';
import { voucherRepository } from '../../src/modules/voucher/voucher.repository.js';

const voucher = (code: string) =>
  voucherRepository.create({
    code,
    discountType: 'FIXED',
    discountValue: 10_000,
    minOrderAmount: null,
    maxDiscountAmount: null,
    validFrom: new Date(),
    validUntil: new Date(),
    usageLimitTotal: null,
    usageLimitPerAccount: null,
    active: true,
    recipientsOnly: false,
    createdAt: new Date(),
  });

describe('withTransaction', () => {
  it('lỗi thì mọi thao tác ghi quay lui, việc sau commit không chạy', async () => {
    let sent = false;
    await expect(
      withTransaction(async () => {
        await voucher('QUAYLUI');
        await afterCommit(() => {
          sent = true;
        });
        throw new Error('hỏng giữa chừng');
      })
    ).rejects.toThrow('hỏng giữa chừng');
    expect(await VoucherModel.countDocuments()).toBe(0);
    expect(sent).toBe(false);
  });

  it('lỗi ở beforeCommit cũng quay lui; giao dịch lồng nhau dùng chung giao dịch ngoài', async () => {
    await expect(
      withTransaction(async () => {
        await withTransaction(() => voucher('LONG'));
        beforeCommit(() => Promise.reject(new Error('không ghi được')));
      })
    ).rejects.toThrow('không ghi được');
    expect(await VoucherModel.countDocuments()).toBe(0);
  });

  it('2 giao dịch cùng sửa 1 bản ghi: cái thua chạy lại, không mất lần cộng nào', async () => {
    const { id } = await taxonomyService.createCategory('Đếm');
    let runs = 0;
    const append = () =>
      withTransaction(async () => {
        runs++;
        const { name } = (await CategoryModel.findById(id).lean())!;
        await new Promise((r) => setTimeout(r, 50));
        await CategoryModel.updateOne({ _id: id }, { $set: { name: `${name}+` } });
      });
    await Promise.all([append(), append()]);
    expect((await CategoryModel.findById(id).lean())!.name).toBe('Đếm++');
    expect(runs).toBeGreaterThan(2);
  });

  it('mã số sinh ngoài giao dịch: quay lui không trả lại số', async () => {
    const first = await nextId('thu');
    await withTransaction(async () => {
      await nextId('thu');
      throw new Error('bỏ');
    }).catch(() => undefined);
    expect(await nextId('thu')).toBe(first + 2);
  });
});
