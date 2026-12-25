import { useState, useRef, useEffect } from 'react';
import useAppStore from '../../store/useAppStore';
import { LANGUAGES } from '../../constants/languages';
import { t } from '../../utils/languageHelper';

export default function LanguageSwitcher() {
  const [isOpen, setIsOpen] = useState(false);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const dropdownRef = useRef(null);

  const currentLang = LANGUAGES.find(l => l.code === language) || LANGUAGES[0];

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-rs-surface-2 border border-rs-border hover:border-rs-blue/40 hover:bg-rs-surface transition-all text-sm"
        aria-label={t('selectLanguage', language)}
        aria-expanded={isOpen}
      >
        <span className="text-xs">{currentLang.flag}</span>
        <span className="text-rs-text-2 font-semibold text-xs tracking-wide hidden sm:inline">
          {currentLang.native}
        </span>
        <svg className={`w-3 h-3 text-rs-text-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute end-0 top-full mt-1 w-48 bg-rs-surface/95 backdrop-blur-sm rounded-lg shadow-lg border border-rs-border overflow-hidden z-50">
          <div className="max-h-64 overflow-y-auto py-1">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                onClick={() => {
                  setLanguage(lang.code);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm transition-all
                  ${language === lang.code
                    ? 'bg-rs-blue-light text-rs-blue'
                    : 'text-rs-text-2 hover:bg-rs-surface-2 hover:text-rs-text'
                  }`}
              >
                <span className="text-sm">{lang.flag}</span>
                <span className="font-semibold" lang={lang.code} dir="auto">{lang.native}</span>
                <span className="text-rs-text-3 text-xs ms-auto" lang="en">{lang.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
