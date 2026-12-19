import React, { useState, useRef, useEffect } from 'react';
import { MoreVertical } from 'lucide-react';

/**
 * Reusable Unified Three-Dot (⋮) Actions Dropdown
 * Replaces scattered table/list buttons with a clean, accessible dropdown menu.
 * 
 * @param {Array} actions - Array of action objects:
 *   [{
 *      label: string,
 *      icon: Component,
 *      onClick: function,
 *      variant: 'default' | 'primary' | 'emerald' | 'amber' | 'danger',
 *      disabled: boolean,
 *      title: string
 *   }]
 * @param {string} align - 'right' | 'left' (default: 'right')
 */
export default function ActionDropdown({ actions = [], align = 'right', className = '' }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Close when clicking outside
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const validActions = actions.filter(Boolean);
  if (validActions.length === 0) return null;

  return (
    <div className={`relative inline-block text-left ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        className={`p-1.5 rounded-lg border transition-all cursor-pointer select-none focus:outline-none ${
          isOpen
            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200/90 shadow-2xs hover:border-slate-300'
        }`}
        title="Actions Menu"
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-orientation="vertical"
          className={`absolute z-50 mt-1 w-48 rounded-xl bg-white/98 backdrop-blur-md border border-slate-200 shadow-xl ring-1 ring-black/5 py-1 text-xs font-medium text-slate-700 animate-in fade-in zoom-in-95 duration-100 ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {validActions.map((action, idx) => {
            const Icon = action.icon;
            const isDanger = action.variant === 'danger';
            const isEmerald = action.variant === 'emerald';
            const isAmber = action.variant === 'amber';
            const isPrimary = action.variant === 'primary';

            return (
              <button
                key={action.label || idx}
                type="button"
                role="menuitem"
                disabled={action.disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                  if (typeof action.onClick === 'function') {
                    action.onClick();
                  }
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isDanger
                    ? 'text-red-700 hover:bg-red-50 hover:text-red-900'
                    : isEmerald
                    ? 'text-emerald-800 hover:bg-emerald-50 hover:text-emerald-950'
                    : isAmber
                    ? 'text-amber-800 hover:bg-amber-50 hover:text-amber-950'
                    : isPrimary
                    ? 'text-blue-700 hover:bg-blue-50 hover:text-blue-900 font-semibold'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                }`}
                title={action.title || action.label}
              >
                {Icon && (
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isDanger
                        ? 'text-red-600'
                        : isEmerald
                        ? 'text-emerald-600'
                        : isAmber
                        ? 'text-amber-600'
                        : isPrimary
                        ? 'text-blue-600'
                        : 'text-slate-500'
                    }`}
                  />
                )}
                <span className="truncate">{action.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
