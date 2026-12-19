import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useIndicLanguage } from '../context/IndicLanguageContext.jsx';
import {
  getTransliterationSuggestionsSync,
  getTransliterationSuggestions
} from '../utils/indicTransliteration.js';

export default function IndicInput({
  value = '',
  onChange,
  onKeyDown,
  onBlur,
  placeholder = '',
  className = '',
  disabled = false,
  required = false,
  name = '',
  id = '',
  autoComplete = 'off',
  showLanguageBadge = true,
  ...restProps
}) {
  const {
    activeLanguage,
    setActiveLanguage,
    isEnabled,
    setIsEnabled,
    toggleEnabled,
    currentLang,
    supportedLanguages
  } = useIndicLanguage();

  const safeValue = value ?? '';
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const badgeRef = useRef(null);
  const latestReqRef = useRef(0);
  const pendingCaretRef = useRef(null);

  const [candidates, setCandidates] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [showCandidates, setShowCandidates] = useState(false);
  const [currentWord, setCurrentWord] = useState('');
  const [wordRange, setWordRange] = useState({ start: 0, end: 0 });
  const [popoverCoords, setPopoverCoords] = useState(null);
  const [showLangMenu, setShowLangMenu] = useState(false);

  const updatePopoverCoords = useCallback(() => {
    if (!inputRef.current || typeof window === 'undefined') return;
    const rect = inputRef.current.getBoundingClientRect();
    const width = Math.max(220, Math.min(340, rect.width || 240));
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpwards = spaceBelow < 210 && rect.top > 210;
    setPopoverCoords({
      top: openUpwards ? rect.top - 6 : rect.bottom + 6,
      left,
      width,
      openUpwards
    });
  }, []);

  useLayoutEffect(() => {
    if (pendingCaretRef.current !== null && inputRef.current && document.activeElement === inputRef.current) {
      const pos = pendingCaretRef.current;
      pendingCaretRef.current = null;
      try {
        inputRef.current.setSelectionRange(pos, pos);
      } catch {
        // ignore selection errors on non-selectable types
      }
    }
  }, [safeValue]);

  useEffect(() => {
    if (!showCandidates) return undefined;
    updatePopoverCoords();
    const handleReposition = () => updatePopoverCoords();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [showCandidates, updatePopoverCoords]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target) &&
        inputRef.current &&
        !inputRef.current.contains(e.target)
      ) {
        setShowCandidates(false);
      }
      if (badgeRef.current && !badgeRef.current.contains(e.target)) {
        setShowLangMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const getCurrentWordAtCaret = (text, caretPos) => {
    if (!text || caretPos <= 0) return { word: '', start: 0, end: 0 };
    const leftText = text.slice(0, caretPos);
    const match = leftText.match(/([a-zA-Z]+)$/);
    if (!match) return { word: '', start: caretPos, end: caretPos };
    return { word: match[1], start: match.index, end: caretPos };
  };

  const updateSuggestions = useCallback((text, caretPos) => {
    if (activeLanguage === 'en' || !isEnabled) {
      setShowCandidates(false);
      return;
    }

    const { word, start, end } = getCurrentWordAtCaret(text, caretPos);
    if (!word || word.length < 1) {
      setShowCandidates(false);
      return;
    }

    setCurrentWord(word);
    setWordRange({ start, end });

    // Immediate 0ms synchronous offline suggestions
    const syncList = getTransliterationSuggestionsSync(word, activeLanguage);
    setCandidates(syncList);
    setSelectedIndex(0);
    setShowCandidates(syncList.length > 0);
    updatePopoverCoords();

    // Non-blocking online enhancement strictly guarded by request sequence ID
    const reqId = ++latestReqRef.current;
    getTransliterationSuggestions(word, activeLanguage)
      .then((remoteList) => {
        if (latestReqRef.current !== reqId) return;
        if (!inputRef.current || document.activeElement !== inputRef.current) return;
        const liveCaret = inputRef.current.selectionStart ?? inputRef.current.value.length;
        const liveCheck = getCurrentWordAtCaret(inputRef.current.value || '', liveCaret);
        if (liveCheck.word !== word) return;
        if (Array.isArray(remoteList) && remoteList.length > 0) {
          setCandidates(remoteList);
        }
      })
      .catch(() => {
        // Keep synchronous offline suggestions
      });
  }, [activeLanguage, isEnabled, updatePopoverCoords]);

  const handleChange = (e) => {
    const nextVal = e.target.value;
    const caretPos = e.target.selectionStart ?? nextVal.length;
    if (typeof onChange === 'function') {
      onChange(e);
    }
    updateSuggestions(nextVal, caretPos);
  };

  const commitSuggestion = (selectedWord, separator = ' ', explicitRange = null) => {
    if (!inputRef.current) return;
    const input = inputRef.current;
    const rawVal = input.value ?? '';
    const range = explicitRange || wordRange;
    const start = Math.max(0, Math.min(range.start, rawVal.length));
    const end = Math.max(start, Math.min(range.end, rawVal.length));
    const before = rawVal.slice(0, start);
    const after = rawVal.slice(end);
    const newVal = `${before}${selectedWord}${separator}${after}`;
    const newCaretPos = before.length + selectedWord.length + separator.length;

    latestReqRef.current += 1;
    pendingCaretRef.current = newCaretPos;
    setShowCandidates(false);

    if (typeof onChange === 'function') {
      onChange({
        target: {
          name,
          id,
          value: newVal
        }
      });
    }

    requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        try {
          inputRef.current.setSelectionRange(newCaretPos, newCaretPos);
        } catch {
          // ignore
        }
      }
    });
  };

  const handleKeyDownInternal = (e) => {
    const input = inputRef.current;
    const rawVal = input ? (input.value ?? '') : safeValue;
    const caretPos = input?.selectionStart ?? rawVal.length;

    if (showCandidates && candidates.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % candidates.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + candidates.length) % candidates.length);
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        const fresh = getCurrentWordAtCaret(rawVal, caretPos);
        const chosen = candidates[selectedIndex] || candidates[0];
        if (fresh.word) {
          commitSuggestion(chosen, e.key === 'Enter' ? '' : ' ', { start: fresh.start, end: fresh.end });
        } else {
          commitSuggestion(chosen, e.key === 'Enter' ? '' : ' ');
        }
        return;
      }
      if (e.key >= '1' && e.key <= '5') {
        const numIdx = parseInt(e.key, 10) - 1;
        if (numIdx < candidates.length) {
          e.preventDefault();
          const fresh = getCurrentWordAtCaret(rawVal, caretPos);
          commitSuggestion(
            candidates[numIdx],
            ' ',
            fresh.word ? { start: fresh.start, end: fresh.end } : null
          );
          return;
        }
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowCandidates(false);
        return;
      }
    } else if (activeLanguage !== 'en' && isEnabled && (e.key === ' ' || e.key === 'Enter')) {
      const fresh = getCurrentWordAtCaret(rawVal, caretPos);
      if (fresh.word) {
        e.preventDefault();
        const syncSuggestions = getTransliterationSuggestionsSync(fresh.word, activeLanguage);
        const chosen = syncSuggestions[0] || fresh.word;
        commitSuggestion(chosen, e.key === 'Enter' ? '' : ' ', { start: fresh.start, end: fresh.end });
        return;
      }
    }

    if (typeof onKeyDown === 'function') {
      onKeyDown(e);
    }
  };

  const handleBlurInternal = (e) => {
    setTimeout(() => {
      if (
        document.activeElement !== inputRef.current &&
        (!dropdownRef.current || !dropdownRef.current.contains(document.activeElement))
      ) {
        setShowCandidates(false);
      }
    }, 120);
    if (typeof onBlur === 'function') {
      onBlur(e);
    }
  };

  const candidatesPortal =
    showCandidates &&
    candidates.length > 0 &&
    popoverCoords &&
    typeof document !== 'undefined' &&
    createPortal(
      <div
        ref={dropdownRef}
        style={{
          position: 'fixed',
          top: popoverCoords.top,
          left: popoverCoords.left,
          width: popoverCoords.width,
          transform: popoverCoords.openUpwards ? 'translateY(-100%)' : 'none',
          zIndex: 9999
        }}
        className="rounded-xl bg-white shadow-2xl border border-amber-300 ring-1 ring-amber-400/20 p-1.5 animate-in fade-in zoom-in-95"
      >
        <div className="flex items-center justify-between px-2 py-0.5 mb-1 text-[10px] font-bold text-amber-800 border-b border-amber-100">
          <span>Suggestions for &ldquo;{currentWord}&rdquo; ({currentLang.native})</span>
          <span className="text-slate-400 font-normal">Space / Enter</span>
        </div>
        <div className="space-y-0.5">
          {candidates.map((cand, idx) => (
            <button
              key={`${cand}-${idx}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                const input = inputRef.current;
                const rawVal = input ? (input.value ?? '') : safeValue;
                const liveCaret = input?.selectionStart ?? rawVal.length;
                const fresh = getCurrentWordAtCaret(rawVal, liveCaret);
                commitSuggestion(
                  cand,
                  ' ',
                  fresh.word ? { start: fresh.start, end: fresh.end } : null
                );
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                selectedIndex === idx
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                  : 'hover:bg-amber-50 text-slate-800'
              }`}
            >
              <span className="font-sans text-sm">{cand}</span>
              <span className={`text-[10px] font-mono ${selectedIndex === idx ? 'text-amber-950 font-bold' : 'text-slate-400'}`}>
                {idx + 1}
              </span>
            </button>
          ))}
        </div>
      </div>,
      document.body
    );

  return (
    <div className="relative w-full">
      <input
        ref={inputRef}
        type="text"
        value={safeValue}
        onChange={handleChange}
        onKeyDown={handleKeyDownInternal}
        onBlur={handleBlurInternal}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        name={name}
        id={id}
        autoComplete={autoComplete}
        className={`${className} ${showLanguageBadge ? 'pr-16' : ''}`}
        {...restProps}
      />

      {showLanguageBadge && (
        <div ref={badgeRef} className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 z-10">
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShowLangMenu((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-extrabold transition-all cursor-pointer select-none ${
              activeLanguage === 'en'
                ? 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                : isEnabled
                  ? 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                  : 'bg-slate-100 text-slate-500 line-through border border-slate-200'
            }`}
            title={`Active Language: ${currentLang.native} (${currentLang.code}). Click to switch language or toggle Ctrl+G.`}
          >
            <span>{currentLang.native}</span>
          </button>

          {showLangMenu && (
            <div className="absolute right-0 top-full mt-1 w-44 rounded-xl bg-white shadow-xl border border-slate-200 p-1.5 z-50 space-y-0.5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between px-2 py-1 text-[10px] font-bold text-slate-500 border-b border-slate-100 mb-1">
                <span>Select Script</span>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    toggleEnabled();
                    inputRef.current?.focus();
                  }}
                  className="text-amber-800 hover:underline cursor-pointer"
                >
                  {isEnabled ? 'Pause' : 'Enable'}
                </button>
              </div>
              {supportedLanguages.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setActiveLanguage(l.code);
                    if (l.code !== 'en') setIsEnabled(true);
                    setShowLangMenu(false);
                    setShowCandidates(false);
                    inputRef.current?.focus();
                  }}
                  className={`w-full flex items-center justify-between px-2 py-1 rounded text-xs text-left cursor-pointer ${
                    activeLanguage === l.code
                      ? 'bg-amber-50 text-amber-950 font-bold'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="font-sans font-bold">{l.native}</span>
                  <span className="text-[10px] text-slate-400 uppercase">{l.code}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {candidatesPortal}
    </div>
  );
}
