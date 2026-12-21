import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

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
  displayValueOverride?: string;
  ariaLabel: string;
  searchPlaceholder?: string;
  allowEmptyOption?: { value: string; label: string };
  hideChevron?: boolean;
  wrapSublabel?: boolean;
  onChange: (nextValue: string) => void;
  /** Called when user enters a temporary one-time text value not saved under Projects */
  onUseCustomValue?: (text: string) => void;
  onSelectedAdvance?: () => void;
  className?: string;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}

export function SearchableCombobox({
  value,
  options,
  placeholder = 'Select…',
  displayValueOverride,
  ariaLabel,
  searchPlaceholder = 'Search or type custom…',
  allowEmptyOption,
  hideChevron = false,
  wrapSublabel = false,
  onChange,
  onUseCustomValue,
  onSelectedAdvance,
  className = '',
  buttonRef,
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 240,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const queryRef = useRef(query);
  queryRef.current = query;
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onUseCustomValueRef = useRef(onUseCustomValue);
  onUseCustomValueRef.current = onUseCustomValue;

  const trimmedQuery = query.trim();

  const allItems = useMemo(() => {
    const base: ComboboxOption[] = allowEmptyOption
      ? [{ value: allowEmptyOption.value, label: allowEmptyOption.label }, ...options]
      : options;
    const q = trimmedQuery.toLowerCase();
    if (!q) return base;
    return base.filter((opt) =>
      `${opt.label} ${opt.sublabel ?? ''}`.toLowerCase().includes(q),
    );
  }, [options, allowEmptyOption, trimmedQuery]);

  const showCustomChoice = useMemo(() => {
    if (!onUseCustomValue || !trimmedQuery) return false;
    const lower = trimmedQuery.toLowerCase();
    return !options.some((o) => o.label.toLowerCase() === lower);
  }, [onUseCustomValue, trimmedQuery, options]);

  const totalActionCount = allItems.length + (showCustomChoice ? 1 : 0);

  const selectedOption: ComboboxOption | undefined = useMemo(() => {
    if (displayValueOverride) {
      return { value, label: displayValueOverride };
    }
    if (allowEmptyOption && value === allowEmptyOption.value) {
      return { value: allowEmptyOption.value, label: allowEmptyOption.label };
    }
    return options.find((o) => o.value === value);
  }, [options, allowEmptyOption, value, displayValueOverride]);

  const isPlaceholder =
    !displayValueOverride &&
    (!selectedOption || (allowEmptyOption && value === allowEmptyOption.value) || value === '');

  const updateMenuPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = Math.max(rect.width, 300);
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
    setActiveIndex(0);
    const t = window.setTimeout(() => searchInputRef.current?.focus(), 0);

    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      const typed = queryRef.current.trim();
      if (typed.length > 0) {
        const lower = typed.toLowerCase();
        const exact = optionsRef.current.find((o) => o.label.toLowerCase() === lower);
        if (exact) {
          onChangeRef.current(exact.value);
        } else if (onUseCustomValueRef.current) {
          onUseCustomValueRef.current(typed);
        }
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

  const selectCustomValue = () => {
    if (!onUseCustomValue || !trimmedQuery) return;
    onUseCustomValue(trimmedQuery);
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
        <span
          className={`flex min-w-0 items-center gap-2 ${wrapSublabel ? '' : 'truncate'} ${
            isPlaceholder ? 'text-neutral-400 dark:text-neutral-500 font-normal' : ''
          }`}
        >
          {selectedOption?.colorDot && (
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: selectedOption.colorDot }}
            />
          )}
          {wrapSublabel && selectedOption && value !== '' && selectedOption.sublabel ? (
            <span className="min-w-0 flex-1">
              <span className="block whitespace-normal break-words leading-snug">
                {selectedOption.label}
              </span>
              <span className="block whitespace-normal break-words text-xs font-normal leading-snug text-neutral-500 dark:text-neutral-400">
                {selectedOption.sublabel}
              </span>
            </span>
          ) : (
            <span
              className={
                wrapSublabel && !isPlaceholder
                  ? 'whitespace-normal break-words leading-snug'
                  : 'truncate'
              }
            >
              {selectedOption && value !== ''
                ? selectedOption.sublabel
                  ? `${selectedOption.label} — ${selectedOption.sublabel}`
                  : selectedOption.label
                : displayValueOverride
                  ? displayValueOverride
                  : placeholder}
            </span>
          )}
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
                      setActiveIndex((i) => Math.min(totalActionCount - 1, i + 1));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setActiveIndex((i) => Math.max(0, i - 1));
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      if (activeIndex < allItems.length && allItems[activeIndex]) {
                        selectOption(allItems[activeIndex].value);
                      } else if (showCustomChoice) {
                        selectCustomValue();
                      }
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
              {allItems.length === 0 && !showCustomChoice ? (
                <div className="px-3 py-2 text-xs text-neutral-400">No matches</div>
              ) : (
                <>
                  {allItems.map((opt, idx) => {
                    const isSelected = opt.value === value && !displayValueOverride;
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
                        <span className="flex min-w-0 flex-col">
                          <span className="flex items-center gap-2 font-medium">
                            {opt.colorDot && (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: opt.colorDot }}
                              />
                            )}
                            <span className="whitespace-normal break-words">{opt.label}</span>
                          </span>
                          {opt.sublabel && (
                            <span className="whitespace-normal break-words text-[11px] font-normal leading-snug text-neutral-400 dark:text-neutral-500">
                              {opt.sublabel}
                            </span>
                          )}
                        </span>
                        {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}

                  {showCustomChoice && (
                    <button
                      type="button"
                      role="option"
                      aria-selected={false}
                      onMouseEnter={() => setActiveIndex(allItems.length)}
                      onClick={selectCustomValue}
                      className={`mt-0.5 flex w-full items-center justify-between gap-2 rounded-md border-t border-black/[0.05] px-2.5 py-2 text-left text-xs transition dark:border-white/[0.06] ${
                        activeIndex === allItems.length
                          ? 'bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white'
                          : 'text-neutral-700 dark:text-neutral-200'
                      }`}
                    >
                      <span className="truncate">
                        Use <strong className="font-semibold">"{trimmedQuery}"</strong>{' '}
                        <span className="text-neutral-400 dark:text-neutral-500">
                          (this entry only)
                        </span>
                      </span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
