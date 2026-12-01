import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Filter, Search, X } from 'lucide-react';

export interface FilterOptionItem {
  value: string;
  label: string;
}

export interface FilterOptionGroup {
  groupLabel: string;
  options: FilterOptionItem[];
}

interface SearchWithFilterDropdownProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  placeholder: string;
  filterValue: string;
  onFilterChange: (value: string) => void;
  filterGroups: FilterOptionGroup[];
  allLabel?: string;
  filterTitle?: string;
  accentColor?: 'emerald' | 'blue';
  className?: string;
  inputAriaLabel?: string;
}

export const SearchWithFilterDropdown: React.FC<SearchWithFilterDropdownProps> = ({
  searchValue,
  onSearchChange,
  placeholder,
  filterValue,
  onFilterChange,
  filterGroups,
  allLabel = 'Tất cả (Không lọc)',
  filterTitle = 'Lọc danh sách',
  accentColor = 'emerald',
  className = 'relative flex-1 min-w-[200px] max-w-md',
  inputAriaLabel,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent | MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const activeOption = filterGroups
    .flatMap((group) => group.options)
    .find((option) => option.value === filterValue);

  const isFiltered = filterValue !== 'all';

  const focusRingClass =
    accentColor === 'blue' ? 'focus:ring-blue-500' : 'focus:ring-emerald-500';
  const activeBadgeClass =
    accentColor === 'blue'
      ? 'bg-blue-100 text-blue-800 border-blue-300'
      : 'bg-emerald-100 text-emerald-800 border-emerald-300';
  const activeOptionClass =
    accentColor === 'blue'
      ? 'bg-blue-50 text-blue-800 font-bold'
      : 'bg-emerald-50 text-emerald-800 font-bold';
  const activeCheckClass =
    accentColor === 'blue' ? 'text-blue-600' : 'text-emerald-600';

  return (
    <div ref={containerRef} className={className}>
      <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={searchValue}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={placeholder}
        aria-label={inputAriaLabel || placeholder}
        className={`w-full h-7 pl-6.5 ${
          searchValue ? 'pr-14' : 'pr-9.5'
        } text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 ${focusRingClass} bg-slate-50/70 hover:bg-slate-50 focus:bg-white transition-colors font-medium text-slate-800 placeholder:font-normal placeholder:text-slate-400`}
      />

      <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
        {searchValue && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="h-5 w-5 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
            title="Xóa từ khóa tìm kiếm"
            aria-label="Xóa từ khóa tìm kiếm"
          >
            <X className="w-3 h-3" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={`h-5 px-1.5 rounded-md border flex items-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
            isFiltered
              ? activeBadgeClass
              : isOpen
              ? 'bg-slate-200/80 text-slate-800 border-slate-300'
              : 'bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-100 border-slate-200'
          }`}
          title={activeOption ? `${filterTitle}: ${activeOption.label}` : filterTitle}
          aria-label={filterTitle}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
        >
          <Filter className="w-2.5 h-2.5 shrink-0" />
          {isFiltered && (
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                accentColor === 'blue' ? 'bg-blue-600' : 'bg-emerald-600'
              }`}
            />
          )}
          <ChevronDown
            className={`w-2.5 h-2.5 shrink-0 transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {isOpen && (
        <div
          role="listbox"
          className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 z-40 w-[min(18rem,calc(100vw-2rem))] sm:w-64 max-h-80 overflow-y-auto bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 text-sm sm:text-xs"
        >
          <button
            type="button"
            onClick={() => {
              onFilterChange('all');
              setIsOpen(false);
            }}
            className={`w-full px-3 py-2.5 sm:py-1.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              filterValue === 'all'
                ? activeOptionClass
                : 'text-slate-700 hover:bg-slate-50 font-medium'
            }`}
          >
            <span className="truncate">{allLabel}</span>
            {filterValue === 'all' && <Check className={`w-3.5 h-3.5 shrink-0 ${activeCheckClass}`} />}
          </button>

          {filterGroups.map((group) => {
            if (!group.options.length) return null;
            return (
              <div key={group.groupLabel} className="mt-1 pt-1 border-t border-slate-100">
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {group.groupLabel}
                </div>
                {group.options.map((option) => {
                  const isActive = filterValue === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        onFilterChange(option.value);
                        setIsOpen(false);
                      }}
                      className={`w-full px-3 py-2.5 sm:py-1.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isActive
                          ? activeOptionClass
                          : 'text-slate-700 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <span className="truncate">{option.label}</span>
                      {isActive && <Check className={`w-3.5 h-3.5 shrink-0 ${activeCheckClass}`} />}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
