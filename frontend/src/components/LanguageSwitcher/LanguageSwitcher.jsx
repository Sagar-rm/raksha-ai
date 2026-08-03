import { useState, useRef, useEffect } from 'react';
import useAppStore from '../../store/useAppStore';
import { LANGUAGES } from '../../constants/languages';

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
        className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-raksha-card-light/50 border border-raksha-border hover:border-raksha-border-light transition-all text-sm"
        aria-label="Switch language"
      >
        <span className="text-xs">{currentLang.flag}</span>
        <span className="text-raksha-text-secondary font-rajdhani font-semibold text-xs tracking-wide hidden sm:inline">
          {currentLang.native}
        </span>
        <svg className={`w-3 h-3 text-raksha-text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-1 w-48 glass-strong rounded-lg shadow-xl border border-raksha-border overflow-hidden animate-fade-in z-50">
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
                    ? 'bg-raksha-blue/10 text-raksha-blue'
                    : 'text-raksha-text-secondary hover:bg-raksha-card-light hover:text-raksha-text'
                  }`}
              >
                <span className="text-sm">{lang.flag}</span>
                <span className="font-rajdhani font-semibold">{lang.native}</span>
                <span className="text-raksha-text-muted text-xs ml-auto">{lang.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
