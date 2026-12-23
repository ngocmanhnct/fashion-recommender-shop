import { useRef } from 'react';
import { birthdateToIso, typeBirthdate } from '../services/registerForm';
import AuthField from './AuthField';
import Icon from './Icon';

/**
 * Ô ngày sinh gõ theo dạng dd/mm/yyyy (ô ngày có sẵn của trình duyệt hiện dạng theo ngôn ngữ của máy,
 * không ép được), hoặc bấm nút lịch để chọn. value, onChange dùng chuỗi dd/mm/yyyy.
 */
function BirthdateField({ value, onChange, ...fieldProps }) {
  const pickerRef = useRef(null);
  return (
    <AuthField
      icon="calendar"
      inputMode="numeric"
      autoComplete="bday"
      placeholder="dd/mm/yyyy"
      value={value}
      onChange={(e) => onChange(typeBirthdate(e.target.value))}
      {...fieldProps}
    >
      <input
        ref={pickerRef}
        type="date"
        className="auth-date-picker"
        tabIndex={-1}
        aria-hidden="true"
        value={birthdateToIso(value) ?? ''}
        onChange={(e) => onChange(e.target.value.split('-').reverse().join('/'))}
      />
      <button
        type="button"
        className="auth-field-toggle"
        aria-label="Mở lịch"
        onClick={() => pickerRef.current.showPicker()}
      >
        <Icon name="calendar" size={20} />
      </button>
    </AuthField>
  );
}

export default BirthdateField;
