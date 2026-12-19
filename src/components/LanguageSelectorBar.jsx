import React, { useState, useRef, useEffect } from 'react';
import { Globe, Check, ChevronDown, Sparkles, Power } from 'lucide-react';
import { useIndicLanguage } from '../context/IndicLanguageContext.jsx';

export default function LanguageSelectorBar({ compact = false, variant = 'header' }) {
  const {
    activeLanguage,
    setActiveLanguage,
    isEnabled,
    setIsEnabled,
    toggleEnabled,
    currentLang,
    supportedLanguages
  } = useIndicLanguage();

  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isDarkHeader = variant === 'header';

  return (
    <div ref={containerRef} className="relative inline-block text-left notranslate">
      {/* Pill Trigger */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer select-none ${
          isDarkHeader
            ? 'bg-white hover:bg-[#F6F2EA] text-[#1C1917] border border-[#E7E0D3] shadow-2xs'
            : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
        }`}
        title={`Typing Language: ${currentLang.label} (${currentLang.native}). Press Ctrl+G to toggle.`}
      >
        <Globe className={`w-3.5 h-3.5 ${isDarkHeader ? 'text-[#B8934A]' : 'text-amber-600'}`} />
        <span className="font-sans font-semibold flex items-center gap-1">
          <span>{currentLang.native}</span>
          {!compact && (
            <span className={`text-[10px] font-normal ${isDarkHeader ? 'text-[#78716C]' : 'text-slate-500'}`}>
              ({currentLang.code})
            </span>
          )}
        </span>

        {/* Enabled Status Dot */}
        {activeLanguage !== 'en' && (
          <span
            className={`w-2 h-2 rounded-full inline-block ${
              isEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'
            }`}
            title={isEnabled ? 'Transliteration active' : 'Transliteration paused'}
          />
        )}

        <ChevronDown className="w-3 h-3 opacity-70 ml-0.5" />
      </button>

      {/* Dropdown Menu */}
      {open && (
        <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white shadow-2xl border border-slate-200 ring-1 ring-black/5 z-50 p-2.5 space-y-2 animate-in fade-in zoom-in-95 duration-100">
          {/* Header & Quick Toggle */}
          <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-slate-100">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                App &amp; Typing Language
              </span>
            </div>
            {activeLanguage !== 'en' && (
              <button
                type="button"
                onClick={toggleEnabled}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                  isEnabled
                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Power className="w-3 h-3" />
                <span>{isEnabled ? 'Active' : 'Paused'}</span>
              </button>
            )}
          </div>

          {/* Language Options List */}
          <div className="grid grid-cols-1 gap-1">
            {supportedLanguages.map((lang) => {
              const isSelected = activeLanguage === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => {
                    setActiveLanguage(lang.code);
                    if (lang.code !== 'en') setIsEnabled(true);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-50 text-amber-950 font-bold border border-amber-200'
                      : 'hover:bg-slate-50 text-slate-700 font-medium'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm">{lang.flag}</span>
                    <span className="font-bold text-slate-900">{lang.native}</span>
                    <span className="text-[11px] text-slate-500 font-sans">({lang.label})</span>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-amber-600" />}
                </button>
              );
            })}
          </div>

          {/* Quick Tip Footer */}
          <div className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-500 space-y-0.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700">Phonetic Conversion:</span>
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] font-bold text-slate-700 shadow-2xs">
                Ctrl + G
              </kbd>
            </div>
            <p className="text-[10px] leading-tight text-slate-500">
              Type naturally in English (e.g. <em>thangam</em> or <em>selvam</em>) and press <strong>Space</strong> to convert.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
