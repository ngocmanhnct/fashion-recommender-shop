import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNavigate } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { useConfirm } from '../../src/hooks/useConfirm';
import { answerConfirm } from '../confirmDialog';
import { renderWithContext } from '../renderWithContext';

function setup(options) {
  const onAnswer = vi.fn();
  let navigate;
  function Page() {
    const confirm = useConfirm();
    navigate = useNavigate();
    return (
      <button type="button" onClick={async () => onAnswer(await confirm(options))}>
        Mở
      </button>
    );
  }
  renderWithContext(<Page />);
  const open = () => userEvent.click(screen.getByRole('button', { name: 'Mở' }));
  return { onAnswer, open, goTo: (path) => act(() => navigate(path)) };
}

describe('ConfirmProvider', () => {
  it('trả true khi đồng ý, false khi từ chối; đóng xong trả con trỏ về nút đã mở', async () => {
    const { onAnswer, open } = setup({ title: 'Làm nhé?', message: 'Giải thích' });
    await open();
    const dialog = screen.getByRole('alertdialog', { name: 'Làm nhé?' });
    expect(dialog).toHaveAccessibleDescription('Giải thích');
    expect(screen.getByRole('button', { name: 'Đồng ý' })).toHaveFocus();
    await answerConfirm('Đồng ý');
    expect(onAnswer).toHaveBeenLastCalledWith(true);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mở' })).toHaveFocus();

    await open();
    await answerConfirm('Không');
    expect(onAnswer).toHaveBeenLastCalledWith(false);
  });

  it('thao tác nguy hiểm thì con trỏ ở nút từ chối', async () => {
    const { open } = setup({ title: 'Xóa?', confirmLabel: 'Xóa', danger: true });
    await open();
    expect(screen.getByRole('button', { name: 'Không' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Xóa' })).toHaveClass('btn-danger');
  });

  it('Esc, bấm nền tối, chuyển trang đều là không', async () => {
    const { onAnswer, open, goTo } = setup({ title: 'Làm nhé?' });
    await open();
    await userEvent.keyboard('{Escape}');
    expect(onAnswer).toHaveBeenCalledTimes(1);

    await open();
    fireEvent.pointerDown(screen.getByRole('alertdialog'));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    fireEvent.pointerDown(document.querySelector('.modal-backdrop'));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));

    await open();
    await goTo('/khac');
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(3));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onAnswer.mock.calls).toEqual([[false], [false], [false]]);
  });
});
