import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { SUPPORTED_LANGUAGES, LANGUAGE_MAP } from '../utils/indicTransliteration.js';

const IndicLanguageContext = createContext(null);

const STORAGE_KEY_LANG = 'MRT Gold_indic_lang';
const STORAGE_KEY_ENABLED = 'MRT Gold_indic_enabled';
const GLOBAL_GT_CONTAINER_ID = 'MRT Gold-global-google-translate';

function setGoogleTranslateCookie(langCode) {
  try {
    const host = window.location.hostname;
    if (!langCode || langCode === 'en') {
      document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
      document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=${host};`;
      document.cookie = `googtrans=/en/en; path=/;`;
    } else {
      document.cookie = `googtrans=/en/${langCode}; path=/;`;
      if (host && host.includes('.')) {
        document.cookie = `googtrans=/en/${langCode}; path=/; domain=${host};`;
      }
    }
  } catch {
    // ignore cookie errors
  }
}

function triggerGoogleTranslate(langCode, retries = 15) {
  try {
    setGoogleTranslateCookie(langCode);
    const gtSelect =
      document.querySelector(`#${GLOBAL_GT_CONTAINER_ID} select.goog-te-combo`) ||
      document.querySelector('select.goog-te-combo');
    if (gtSelect) {
      if (langCode === 'en') {
        const hasEn = Array.from(gtSelect.options || []).some((o) => o.value === 'en');
        gtSelect.value = hasEn ? 'en' : '';
        gtSelect.dispatchEvent(new Event('change', { bubbles: true }));
        // If Google Translate still holds translated DOM classes, reload cleanly to restore English
        setTimeout(() => {
          if (
            document.documentElement.classList.contains('translated-ltr') ||
            document.documentElement.classList.contains('translated-rtl')
          ) {
            setGoogleTranslateCookie('en');
            window.location.reload();
          }
        }, 250);
        return true;
      }

      const hasTarget = Array.from(gtSelect.options || []).some((o) => o.value === langCode);
      if (hasTarget) {
        gtSelect.value = langCode;
        gtSelect.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
    }
    if (retries > 0) {
      setTimeout(() => triggerGoogleTranslate(langCode, retries - 1), 300);
    }
  } catch {
    // ignore
  }
  return false;
}

export function IndicLanguageProvider({ children }) {
  const [activeLanguage, setActiveLanguageState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LANG);
      if (saved && LANGUAGE_MAP[saved]) return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const [isEnabled, setIsEnabledState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ENABLED);
      if (saved !== null) return saved === 'true';
    } catch {
      // ignore
    }
    return true;
  });

  // Initialize hidden global Google Translate element for live full-app translation
  useEffect(() => {
    if (typeof document === 'undefined') return;

    let container = document.getElementById(GLOBAL_GT_CONTAINER_ID);
    if (!container) {
      container = document.createElement('div');
      container.id = GLOBAL_GT_CONTAINER_ID;
      container.className = 'notranslate';
      container.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1;';
      document.body.appendChild(container);
    }

    const initGlobalTranslate = () => {
      const target = document.getElementById(GLOBAL_GT_CONTAINER_ID);
      if (!target || !window.google?.translate?.TranslateElement) return;
      if (!target.querySelector('select.goog-te-combo')) {
        try {
          new window.google.translate.TranslateElement(
            {
              pageLanguage: 'en',
              includedLanguages: 'en,ta,hi,te,kn,ml,mr,gu,bn',
              autoDisplay: false
            },
            GLOBAL_GT_CONTAINER_ID
          );
        } catch {
          // ignore
        }
      }
      if (activeLanguage && activeLanguage !== 'en') {
        setTimeout(() => triggerGoogleTranslate(activeLanguage, 4), 250);
      }
    };

    window.MRT GoldGlobalTranslateInit = initGlobalTranslate;

    if (window.google?.translate?.TranslateElement) {
      initGlobalTranslate();
    } else if (!document.getElementById('MRT Gold-global-gt-script')) {
      const script = document.createElement('script');
      script.id = 'MRT Gold-global-gt-script';
      script.src = 'https://translate.google.com/translate_a/element.js?cb=MRT GoldGlobalTranslateInit';
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  const setActiveLanguage = useCallback((langCode) => {
    if (LANGUAGE_MAP[langCode]) {
      setActiveLanguageState(langCode);
      try {
        localStorage.setItem(STORAGE_KEY_LANG, langCode);
      } catch {
        // ignore
      }
      triggerGoogleTranslate(langCode);
    }
  }, []);

  const setIsEnabled = useCallback((val) => {
    setIsEnabledState(val);
    try {
      localStorage.setItem(STORAGE_KEY_ENABLED, String(val));
    } catch {
      // ignore
    }
  }, []);

  const toggleEnabled = useCallback(() => {
    setIsEnabledState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY_ENABLED, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Global Ctrl+G shortcut to toggle Indic typing on/off
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        toggleEnabled();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleEnabled]);

  const currentLang = LANGUAGE_MAP[activeLanguage] || LANGUAGE_MAP.ta;

  return (
    <IndicLanguageContext.Provider
      value={{
        activeLanguage,
        setActiveLanguage,
        isEnabled,
        setIsEnabled,
        toggleEnabled,
        currentLang,
        supportedLanguages: SUPPORTED_LANGUAGES
      }}
    >
      {children}
    </IndicLanguageContext.Provider>
  );
}

export function useIndicLanguage() {
  const ctx = useContext(IndicLanguageContext);
  if (!ctx) {
    return {
      activeLanguage: 'ta',
      setActiveLanguage: () => {},
      isEnabled: true,
      setIsEnabled: () => {},
      toggleEnabled: () => {},
      currentLang: LANGUAGE_MAP.ta,
      supportedLanguages: SUPPORTED_LANGUAGES
    };
  }
  return ctx;
}
