import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import SurveyNotice from '../../src/components/SurveyNotice';
import { writeLocalSurvey } from '../../src/services/surveyStorage';
import { authValue, renderWithContext, users } from '../renderWithContext';

const dialog = () => screen.queryByRole('dialog', { name: 'Cho chúng mình biết gu của bạn' });

describe('SurveyNotice: thông báo mời làm khảo sát', () => {
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    document.body.style.overflow = '';
  });

  it('chưa làm khảo sát thì hiện khung giữa màn hình, nút chính dẫn tới khảo sát', () => {
    renderWithContext(<SurveyNotice />);
    expect(dialog()).toHaveAttribute('aria-modal', 'true');
    const start = screen.getByRole('link', { name: 'Làm khảo sát ngay' });
    expect(start).toHaveAttribute('href', '/survey');
    expect(start).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('mới tìm quà cho người khác thì vẫn mời làm khảo sát cho mình', () => {
    writeLocalSurvey('GIFT');
    renderWithContext(<SurveyNotice />);
    expect(dialog()).toBeInTheDocument();
  });

  it('đã làm hoặc đã bỏ qua thì không hiện; quản trị viên không thấy', () => {
    writeLocalSurvey('SKIPPED');
    const { unmount } = renderWithContext(<SurveyNotice />);
    expect(dialog()).not.toBeInTheDocument();
    unmount();
    localStorage.clear();
    renderWithContext(<SurveyNotice />, { auth: authValue({ user: users.ADMIN }) });
    expect(dialog()).not.toBeInTheDocument();
  });

  it('"Để sau" ẩn trong phiên này, không ghi nhận bỏ qua, trả lại cuộn trang', async () => {
    const { unmount } = renderWithContext(<SurveyNotice />);
    await userEvent.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(dialog()).not.toBeInTheDocument();
    expect(localStorage.getItem('fashionshop.survey')).toBeNull();
    expect(document.body.style.overflow).toBe('');

    unmount();
    renderWithContext(<SurveyNotice />);
    expect(dialog()).not.toBeInTheDocument();
  });

  it('Esc, nút đóng và bấm ra ngoài khung đều ẩn trong phiên này', async () => {
    const { unmount } = renderWithContext(<SurveyNotice />);
    await userEvent.keyboard('{Escape}');
    expect(dialog()).not.toBeInTheDocument();
    unmount();

    sessionStorage.clear();
    const second = renderWithContext(<SurveyNotice />);
    await userEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(dialog()).not.toBeInTheDocument();
    second.unmount();

    sessionStorage.clear();
    renderWithContext(<SurveyNotice />);
    await userEvent.click(document.querySelector('.survey-notice-backdrop'));
    expect(dialog()).not.toBeInTheDocument();
    expect(sessionStorage.getItem('fashionshop.survey-later')).toBe('1');
  });

  it('bấm vào trong khung không đóng', async () => {
    renderWithContext(<SurveyNotice />);
    await userEvent.click(screen.getByRole('heading', { name: 'Cho chúng mình biết gu của bạn' }));
    expect(dialog()).toBeInTheDocument();
  });

  it('"Không hỏi lại" ghi nhận bỏ qua khảo sát', async () => {
    renderWithContext(<SurveyNotice />);
    await userEvent.click(screen.getByRole('button', { name: 'Không hỏi lại' }));
    expect(dialog()).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('fashionshop.survey')).status).toBe('SKIPPED');
  });
});
