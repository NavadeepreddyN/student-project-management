import React from 'react';
import { evaluatePasswordStrength } from '../utils/validators';
import { IconCheck } from './Icons';

const LABEL_COLORS = {
  0: '#64748b',
  1: '#a63a3a',
  2: '#b35b2a',
  3: '#8f6617',
  4: '#2d4f78',
  5: '#1f6443',
};

export default function PasswordStrengthMeter({ password }) {
  const result = evaluatePasswordStrength(password);
  const color = LABEL_COLORS[result.level];

  const items = [
    { key: 'min_length', text: '8+ characters' },
    { key: 'recommended_length', text: '12+ recommended' },
    { key: 'has_uppercase', text: 'Uppercase (A–Z)' },
    { key: 'has_lowercase', text: 'Lowercase (a–z)' },
    { key: 'has_number', text: 'Number (0–9)' },
    { key: 'has_special', text: 'Symbol (!@#$...)' },
  ];

  return (
    <div className="strength-meter">
      <div className="strength-header">
        <span className="strength-title">Password strength</span>
        <span className="strength-label" style={{ color }}>
          {result.label}
          {password ? ` · ${result.score}/100` : ''}
        </span>
      </div>
      <div className="strength-bars" aria-label={`Password strength: ${result.label}`}>
        {[1, 2, 3, 4, 5].map((seg) => (
          <div
            key={seg}
            className={`strength-segment ${result.level >= seg ? `level-${result.level}` : ''}`}
          />
        ))}
      </div>
      <div className="strength-checklist">
        {items.map((item) => {
          const passed = result.checks[item.key];
          return (
            <div key={item.key} className={`strength-check-item ${passed ? 'passed' : ''}`}>
              <span className="strength-check-dot">
                {passed && <IconCheck size={8} />}
              </span>
              <span>{item.text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
