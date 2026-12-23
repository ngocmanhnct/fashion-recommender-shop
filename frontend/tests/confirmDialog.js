import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** Bấm nút trong hộp hỏi lại (ConfirmDialog) đang mở; trả về chữ trong hộp để kiểm tra câu hỏi. */
export async function answerConfirm(buttonName) {
  const dialog = await screen.findByRole('alertdialog');
  const text = dialog.textContent;
  await userEvent.click(within(dialog).getByRole('button', { name: buttonName }));
  return text;
}
