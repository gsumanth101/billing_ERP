import React, { useEffect, useState } from 'react';
import { TextField, TextFieldProps } from '@mui/material';

interface NumberFieldProps extends Omit<TextFieldProps, 'value' | 'onChange' | 'type'> {
  value: number | null | undefined;
  onValueChange: (value: number) => void;
  allowDecimal?: boolean;
  min?: number;
  max?: number;
}

/**
 * Controlled numeric input that avoids the "05" leading-zero appending bug.
 * Displays an empty string when cleared while typing and emits clean numbers.
 */
export const NumberField: React.FC<NumberFieldProps> = ({
  value,
  onValueChange,
  allowDecimal = true,
  min = 0,
  max,
  placeholder = '0',
  onFocus,
  onBlur,
  ...rest
}) => {
  const [text, setText] = useState<string>(value === 0 || value == null ? '' : String(value));

  useEffect(() => {
    const parsed = text === '' ? 0 : Number(text);
    const numVal = value ?? 0;
    if (parsed !== numVal) {
      setText(numVal === 0 ? '' : String(numVal));
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value;
    if (raw === '') {
      setText('');
      onValueChange(0);
      return;
    }

    const regex = allowDecimal ? /^\d*\.?\d*$/ : /^\d*$/;
    if (!regex.test(raw)) return;

    // Strip leading zeros like "05" -> "5" while preserving "0."
    if (raw.length > 1 && raw.startsWith('0') && !raw.startsWith('0.')) {
      raw = raw.replace(/^0+/, '') || '0';
    }

    let num = Number(raw);
    if (Number.isNaN(num)) return;
    if (min !== undefined && num < min) num = min;
    if (max !== undefined && num > max) {
      num = max;
      raw = String(max);
    }

    setText(raw);
    onValueChange(num);
  };

  return (
    <TextField
      {...rest}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      placeholder={placeholder}
      value={text}
      onChange={handleChange}
      onFocus={(e) => {
        e.target.select();
        onFocus?.(e);
      }}
      onBlur={(e) => {
        if (text === '.' || text === '') {
          setText('');
          onValueChange(0);
        }
        onBlur?.(e);
      }}
    />
  );
};
