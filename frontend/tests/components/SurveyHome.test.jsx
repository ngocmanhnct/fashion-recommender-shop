import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import SurveyHome from '../../src/components/SurveyHome';
import { renderWithContext } from '../renderWithContext';

describe('SurveyHome: thông báo mời làm khảo sát', () => {
  afterEach(() => {
    sessionStorage.clear();
  });

  it('chưa làm khảo sát thì hiện thông báo có nút bắt đầu dẫn tới trang khảo sát', () => {
    renderWithContext(<SurveyHome />);
    const notice = screen.getByRole('dialog', { name: 'Bạn đang tìm gì?' });
    expect(notice).toHaveClass('survey-notice');
    expect(screen.getByRole('link', { name: 'Bắt đầu' })).toHaveAttribute('href', '/survey');
  });

  it('bấm "Để sau" thì ẩn trong phiên này, không ghi nhận bỏ qua', async () => {
    const { unmount } = renderWithContext(<SurveyHome />);
    await userEvent.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(localStorage.getItem('fashionshop.survey')).toBeNull();

    unmount();
    renderWithContext(<SurveyHome />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('nút đóng cũng chỉ ẩn trong phiên này', async () => {
    renderWithContext(<SurveyHome />);
    await userEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sessionStorage.getItem('fashionshop.survey-later')).toBe('1');
  });

  it('bấm "Không hỏi lại" thì ghi nhận bỏ qua khảo sát', async () => {
    renderWithContext(<SurveyHome />);
    await userEvent.click(screen.getByRole('button', { name: 'Không hỏi lại' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('fashionshop.survey')).status).toBe('SKIPPED');
  });
});
