import React, { useCallback, useRef, useState } from 'react';

export interface SpamMetadata {
  _hp: string;
  _ts: number;
  _elapsed: number;
}

interface UseSpamGuardOptions {
  minDwellMs?: number;
  cooldownMs?: number;
  maxUrls?: number;
}

const URL_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;
const REPEATED_CHAR_REGEX = /(.)\1{14,}/;

export function hasSuspiciousSpamContent(texts: (string | undefined)[], maxUrls = 3): boolean {
  for (const raw of texts) {
    if (!raw || typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const matches = trimmed.match(URL_REGEX);
    if (matches && matches.length > maxUrls) {
      return true;
    }
    if (REPEATED_CHAR_REGEX.test(trimmed)) {
      return true;
    }
  }
  return false;
}

export interface SpamCheckResult {
  ok: boolean;
  spamMeta?: SpamMetadata;
  reason?: string;
}

export function useSpamGuard(options: UseSpamGuardOptions = {}) {
  const { minDwellMs = 350, cooldownMs = 900, maxUrls = 3 } = options;
  const [honeypot, setHoneypot] = useState('');
  const mountTsRef = useRef<number>(Date.now());
  const lastSubmitTsRef = useRef<number>(0);

  const resetTimer = useCallback(() => {
    mountTsRef.current = Date.now();
  }, []);

  const getSpamPayload = useCallback((): SpamMetadata => {
    const now = Date.now();
    return {
      _hp: honeypot,
      _ts: mountTsRef.current,
      _elapsed: Math.max(0, now - mountTsRef.current),
    };
  }, [honeypot]);

  const validateBeforeSubmit = useCallback(
    (
      textInputs: (string | undefined)[] = [],
      locale: 'en' | 'fr' = 'en'
    ): SpamCheckResult => {
      const now = Date.now();
      const elapsed = now - mountTsRef.current;

      if (honeypot.trim().length > 0) {
        return {
          ok: false,
          reason:
            locale === 'en'
              ? 'Automated submission blocked. Please try again.'
              : 'Soumission automatisée bloquée. Veuillez réessayer.',
        };
      }

      if (elapsed < minDwellMs) {
        return {
          ok: false,
          reason:
            locale === 'en'
              ? 'Please take a moment before submitting this form.'
              : 'Veuillez patienter un instant avant d\'envoyer ce formulaire.',
        };
      }

      if (now - lastSubmitTsRef.current < cooldownMs) {
        return {
          ok: false,
          reason:
            locale === 'en'
              ? 'Please wait a second before submitting again.'
              : 'Veuillez patienter une seconde avant de soumettre à nouveau.',
        };
      }

      if (hasSuspiciousSpamContent(textInputs, maxUrls)) {
        return {
          ok: false,
          reason:
            locale === 'en'
              ? 'Your input appears to contain spam links or repetitive characters.'
              : 'Votre saisie semble contenir des liens indésirables ou des caractères répétitifs.',
        };
      }

      lastSubmitTsRef.current = now;
      return {
        ok: true,
        spamMeta: {
          _hp: honeypot,
          _ts: mountTsRef.current,
          _elapsed: elapsed,
        },
      };
    },
    [honeypot, minDwellMs, cooldownMs, maxUrls]
  );

  return {
    honeypot,
    setHoneypot,
    resetTimer,
    getSpamPayload,
    validateBeforeSubmit,
  };
}

interface HoneypotFieldProps {
  value: string;
  onChange: (value: string) => void;
  fieldName?: string;
}

export const HoneypotField: React.FC<HoneypotFieldProps> = ({
  value,
  onChange,
  fieldName = 'company_website_url',
}) => {
  return (
    <div
      aria-hidden="true"
      className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden opacity-0 pointer-events-none"
    >
      <label htmlFor={`hp_${fieldName}`}>Leave this field blank</label>
      <input
        id={`hp_${fieldName}`}
        name={fieldName}
        type="text"
        tabIndex={-1}
        autoComplete="new-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
};
