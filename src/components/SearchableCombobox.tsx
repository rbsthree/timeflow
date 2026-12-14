import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus, Search } from 'lucide-react';

export interface ComboboxOption {
  value: string;
  label: string;
  sublabel?: string;
  colorDot?: string;
}

interface SearchableComboboxProps {
  value: string;
  options: ComboboxOption[];
  placeholder?: string;
  ariaLabel: string;
  searchPlaceholder?: string;
  allowEmptyOption?: { value: string; label: string };
  hideChevron?: boolean;
  onChange: (nextValue: string) => void;
  onCreateNew?: (code: string, label: string) => void;
  onSelectedAdvance?: () => void;
  className?: string;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}

export function SearchableCombobox({
  value,
  options,
  placeholder = 'Select…',
  ariaLabel,
  searchPlaceholder = 'Search…',
  allowEmptyOption,
  hideChevron = false,
  onChange,
  onCreateNew,
  onSelectedAdvance,
  className = '',
  buttonRef,
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [creating, setCreating] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 240,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const allItems = useMemo(() => {
    const base: ComboboxOption[] = allowEmptyOption
      ? [{ value: allowEmptyOption.value, label: allowEmptyOption.label }, ...options]
      : options;
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter((opt) =>
      `${opt.label} ${opt.sublabel ?? ''}`.toLowerCase().includes(q),
    );
  }, [options, allowEmptyOption, query]);

  const selectedOption: ComboboxOption | undefined = useMemo(() => {
    if (allowEmptyOption && value === allowEmptyOption.value) {
      return { value: allowEmptyOption.value, label: allowEmptyOption.label };
    }
    return options.find((o) => o.value === value);
  }, [options, allowEmptyOption, value]);

  const updateMenuPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = Math.max(rect.width, 230);
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow < 250 && rect.top > 250 ? Math.max(8, rect.top - 248) : rect.bottom + 4;
    const left = Math.min(rect.left, Math.max(8, window.innerWidth - menuWidth - 12));
    setMenuPos({ top, left, width: menuWidth });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setCreating(false);
    setActiveIndex(0);
    const t = window.setTimeout(() => searchInputRef.current?.focus(), 0);

    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onResizeOrScroll = () => updateMenuPosition();

    document.addEventListener('mousedown', onOutside);
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [open]);

  const selectOption = (val: string) => {
    onChange(val);
    setOpen(false);
    if (onSelectedAdvance) {
      window.setTimeout(onSelectedAdvance, 0);
    }
  };

  const handleCreateSubmit = () => {
    if (!newCode.trim() || !onCreateNew) return;
    onCreateNew(newCode.trim(), newLabel.trim());
    setCreating(false);
    setNewCode('');
    setNewLabel('');
    setOpen(false);
    if (onSelectedAdvance) {
      window.setTimeout(onSelectedAdvance, 0);
    }
  };

  return (
    <>
      <button
        ref={(el) => {
          triggerRef.current = el;
          buttonRef?.(el);
        }}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`flex w-full min-w-0 items-center justify-between gap-1 rounded-lg border border-transparent px-2 py-1 text-left outline-none transition hover:bg-black/[0.035] focus:bg-white focus:ring-1 focus:ring-black/15 dark:hover:bg-white/[0.045] dark:focus:bg-[#232329] dark:focus:ring-white/20 ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          {selectedOption?.colorDot && (
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: selectedOption.colorDot }}
            />
          )}
          <span className="truncate">
            {selectedOption
              ? selectedOption.sublabel
                ? `${selectedOption.label} — ${selectedOption.sublabel}`
                : selectedOption.label
              : placeholder}
          </span>
        </span>
        {!hideChevron && <ChevronDown className="h-3.5 w-3.5 shrink-0 text-neutral-400" />}
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: menuPos.top, left: menuPos.left, width: menuPos.width }}
            className="fixed z-50 overflow-hidden rounded-xl border border-black/[0.08] bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#1f1f24]"
          >
            {creating ? (
              <div className="space-y-2 p-2.5 text-xs">
                <div className="font-medium text-neutral-800 dark:text-neutral-200">
                  Add new task code
                </div>
                <input
                  type="text"
                  autoFocus
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="Code / CCN (e.g. ENG-204)"
                  className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                />
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Label (optional)"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateSubmit();
                    } else if (e.key === 'Escape') {
                      setCreating(false);
                    }
                  }}
                  className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                />
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="rounded-md px-2 py-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!newCode.trim()}
                    onClick={handleCreateSubmit}
                    className="rounded-md bg-neutral-900 px-2.5 py-1 font-medium text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
                  >
                    Save Code
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="border-b border-neutral-100 p-1.5 dark:border-neutral-800">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setActiveIndex(0);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setActiveIndex((i) => Math.min(allItems.length - 1, i + 1));
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setActiveIndex((i) => Math.max(0, i - 1));
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          const target = allItems[activeIndex];
                          if (target) selectOption(target.value);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setOpen(false);
                          triggerRef.current?.focus();
                        }
                      }}
                      placeholder={searchPlaceholder}
                      className="w-full rounded-md bg-neutral-50 py-1.5 pl-7 pr-2 text-xs text-neutral-900 placeholder-neutral-400 outline-none dark:bg-neutral-800 dark:text-neutral-100 dark:placeholder-neutral-500"
                    />
                  </div>
                </div>

                <div role="listbox" className="max-h-52 overflow-y-auto p-1">
                  {allItems.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-neutral-400">No matches</div>
                  ) : (
                    allItems.map((opt, idx) => {
                      const isSelected = opt.value === value;
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={opt.value || '__empty__'}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => selectOption(opt.value)}
                          className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                            isActive
                              ? 'bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white'
                              : 'text-neutral-700 dark:text-neutral-300'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2 truncate">
                            {opt.colorDot && (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: opt.colorDot }}
                              />
                            )}
                            <span className="truncate font-medium">{opt.label}</span>
                            {opt.sublabel && (
                              <span className="truncate font-normal text-neutral-400 dark:text-neutral-500">
                                — {opt.sublabel}
                              </span>
                            )}
                          </span>
                          {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>

                {onCreateNew && (
                  <div className="border-t border-neutral-100 p-1 dark:border-neutral-800">
                    <button
                      type="button"
                      onClick={() => setCreating(true)}
                      className="flex w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add new task code…
                    </button>
                  </div>
                )}
              </>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
