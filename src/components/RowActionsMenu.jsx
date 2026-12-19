import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical, Eye, Edit3, Trash2, Printer } from 'lucide-react';

/**
 * Standardized RowActionsMenu Component
 * Displays a clean Three-Dot (⋮) button that opens a dropdown containing:
 * 1. View (Eye icon)
 * 2. Optional Pledge Print (Printer icon, when onPrint prop is provided)
 * 3. Edit (Edit3 icon)
 * 4. Delete (Trash2 icon)
 *
 * Closes cleanly on outside click, Escape key, or when an action is selected.
 */
export default function RowActionsMenu({
  onView,
  onPrint = null,
  onEdit,
  onDelete,
  viewLabel = 'View',
  printLabel = 'Pledge Print',
  editLabel = 'Edit',
  deleteLabel = 'Delete',
  viewTitle = 'View record details',
  printTitle = 'Print Pledge Ticket',
  editTitle = 'Edit record',
  deleteTitle = 'Delete record',
  disabled = false,
  deleteDisabled = false,
  align = 'right',
  className = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState(null);
  const containerRef = useRef(null);
  const menuRef = useRef(null);

  const updatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 175 && rect.top > 175;
    setMenuPos({
      top: openUpward ? undefined : rect.bottom + 4,
      bottom: openUpward ? window.innerHeight - rect.top + 4 : undefined,
      left: align === 'left' ? Math.max(8, rect.left) : undefined,
      right: align === 'left' ? undefined : Math.max(8, window.innerWidth - rect.right),
    });
  }, [align]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    function handleClickOutside(event) {
      const inButton = containerRef.current && containerRef.current.contains(event.target);
      const inMenu = menuRef.current && menuRef.current.contains(event.target);
      if (!inButton && !inMenu) {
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
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen, updatePosition]);

  const hasAnyAction = Boolean(onView || onPrint || onEdit || onDelete);
  if (!hasAnyAction) return null;

  return (
    <div className={`relative inline-block text-left ${className}`} ref={containerRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        className={`p-1.5 rounded-lg border transition-all cursor-pointer select-none focus:outline-none ${
          isOpen
            ? 'bg-[#0B1B3B] text-amber-300 border-[#0B1B3B] shadow-sm ring-2 ring-amber-400/30'
            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200/90 shadow-2xs hover:border-slate-300'
        } disabled:opacity-40 disabled:cursor-not-allowed`}
        title="Row Actions (⋮)"
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {isOpen && menuPos && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-orientation="vertical"
          style={{
            position: 'fixed',
            top: menuPos.top,
            bottom: menuPos.bottom,
            left: menuPos.left,
            right: menuPos.right,
          }}
          className="z-[90] w-38 rounded-xl bg-white/98 backdrop-blur-md border border-slate-200 shadow-xl ring-1 ring-black/5 py-1 text-xs font-semibold text-slate-700 animate-in fade-in zoom-in-95 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          {/* 1. VIEW */}
          {onView && (
            <button
              type="button"
              role="menuitem"
              title={viewTitle}
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
                onView();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer group"
            >
              <Eye className="w-3.5 h-3.5 text-blue-600 group-hover:scale-110 transition-transform" />
              <span>{viewLabel}</span>
            </button>
          )}

          {/* 1b. PLEDGE PRINT (Optional, e.g. Loan Entry View Actions) */}
          {onPrint && (
            <button
              type="button"
              role="menuitem"
              title={printTitle}
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
                onPrint();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-amber-50 hover:text-amber-900 transition-colors cursor-pointer group"
            >
              <Printer className="w-3.5 h-3.5 text-amber-600 group-hover:scale-110 transition-transform" />
              <span>{printLabel}</span>
            </button>
          )}

          {/* 2. EDIT */}
          {onEdit && (
            <button
              type="button"
              role="menuitem"
              title={editTitle}
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
                onEdit();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-amber-50 hover:text-amber-800 transition-colors cursor-pointer group"
            >
              <Edit3 className="w-3.5 h-3.5 text-amber-600 group-hover:scale-110 transition-transform" />
              <span>{editLabel}</span>
            </button>
          )}

          {/* 3. DELETE */}
          {onDelete && (
            <button
              type="button"
              role="menuitem"
              disabled={deleteDisabled}
              title={deleteTitle}
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
                onDelete();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-red-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer group border-t border-slate-100 mt-0.5 pt-1.5"
            >
              <Trash2 className="w-3.5 h-3.5 text-red-600 group-hover:scale-110 transition-transform" />
              <span>{deleteLabel}</span>
            </button>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
