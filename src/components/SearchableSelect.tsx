"use client";

import React, { useState, useRef, useEffect, useMemo, useId } from "react";
import { ChevronDown, Search, X, Check } from "lucide-react";

export type SelectOption = {
  value: string;
  label: string;
  subLabel?: string;
  badge?: string;
};

type SearchableSelectProps = {
  label: string;
  icon?: React.ElementType;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  allOptionLabel?: string;
};

function buildVisibleItems(
  options: SelectOption[],
  search: string,
  allOptionLabel: string
): SelectOption[] {
  const q = search.trim().toLowerCase();
  const filtered = !q
    ? options
    : options.filter(
        (opt) =>
          opt.label.toLowerCase().includes(q) ||
          opt.value.toLowerCase().includes(q) ||
          (opt.subLabel && opt.subLabel.toLowerCase().includes(q)) ||
          (opt.badge && opt.badge.toLowerCase().includes(q))
      );

  if (!search) {
    return [{ value: "ALL", label: allOptionLabel }, ...filtered];
  }
  return filtered;
}

function getInitialHighlightIndex(
  items: SelectOption[],
  currentValue: string
): number {
  if (items.length === 0) return -1;
  const idx = items.findIndex((item) => item.value === currentValue);
  return idx >= 0 ? idx : 0;
}

export default function SearchableSelect({
  label,
  icon: Icon,
  options,
  value,
  onChange,
  placeholder = "Pilih...",
  allOptionLabel = "Semua",
}: SearchableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const baseId = useId();
  const labelId = `${baseId}-label`;
  const listboxId = `${baseId}-listbox`;
  const getOptionId = (index: number) => `${baseId}-option-${index}`;

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Build unified visible items (including "ALL" when !search)
  const visibleItems = useMemo(
    () => buildVisibleItems(options, search, allOptionLabel),
    [options, search, allOptionLabel]
  );

  const safeHighlightedIndex =
    visibleItems.length === 0
      ? -1
      : Math.min(Math.max(highlightedIndex, 0), visibleItems.length - 1);

  const activeDescendantId =
    isOpen && safeHighlightedIndex >= 0
      ? getOptionId(safeHighlightedIndex)
      : undefined;

  // Close on click outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  // Focus search input when dropdown opens, reset search when closed
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 20);
      return () => clearTimeout(timer);
    } else {
      setSearch("");
      setHighlightedIndex(-1);
    }
  }, [isOpen]);

  // Scroll highlighted option into view
  useEffect(() => {
    if (!isOpen || safeHighlightedIndex < 0) return;
    const optionEl = optionRefs.current[safeHighlightedIndex];
    if (optionEl && typeof optionEl.scrollIntoView === "function") {
      optionEl.scrollIntoView({ block: "nearest" });
    }
  }, [isOpen, safeHighlightedIndex]);

  // Find currently selected option
  const selectedOption = useMemo(() => {
    if (value === "ALL") return null;
    return options.find((opt) => opt.value === value) || null;
  }, [options, value]);

  const openDropdown = () => {
    const initialItems = buildVisibleItems(options, "", allOptionLabel);
    setSearch("");
    setHighlightedIndex(getInitialHighlightIndex(initialItems, value));
    setIsOpen(true);
  };

  const closeDropdown = (returnFocus: boolean) => {
    setIsOpen(false);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  };

  const updateSearch = (nextSearch: string) => {
    setSearch(nextSearch);
    const nextItems = buildVisibleItems(options, nextSearch, allOptionLabel);
    setHighlightedIndex(getInitialHighlightIndex(nextItems, value));
  };

  const handleSelect = (val: string) => {
    onChange(val);
    closeDropdown(true);
  };

  const handleNavigationKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown": {
        e.preventDefault();
        if (visibleItems.length === 0) return;
        setHighlightedIndex((prev) =>
          prev < 0 ? 0 : (prev + 1) % visibleItems.length
        );
        break;
      }
      case "ArrowUp": {
        e.preventDefault();
        if (visibleItems.length === 0) return;
        setHighlightedIndex((prev) =>
          prev <= 0 ? visibleItems.length - 1 : prev - 1
        );
        break;
      }
      case "Home": {
        e.preventDefault();
        if (visibleItems.length === 0) return;
        setHighlightedIndex(0);
        break;
      }
      case "End": {
        e.preventDefault();
        if (visibleItems.length === 0) return;
        setHighlightedIndex(visibleItems.length - 1);
        break;
      }
      case "Enter": {
        e.preventDefault();
        if (safeHighlightedIndex >= 0 && visibleItems[safeHighlightedIndex]) {
          handleSelect(visibleItems[safeHighlightedIndex].value);
        }
        break;
      }
      case "Escape": {
        e.preventDefault();
        closeDropdown(true);
        break;
      }
      default:
        break;
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!isOpen) {
      if (
        e.key === "ArrowDown" ||
        e.key === "ArrowUp" ||
        e.key === "Enter" ||
        e.key === " "
      ) {
        e.preventDefault();
        openDropdown();
      }
      return;
    }

    handleNavigationKeyDown(e);
  };

  const handleContainerBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (
      isOpen &&
      e.relatedTarget &&
      containerRef.current &&
      !containerRef.current.contains(e.relatedTarget as Node)
    ) {
      setIsOpen(false);
    }
  };

  return (
    <div
      className="relative"
      ref={containerRef}
      onBlur={handleContainerBlur}
    >
      {/* Label row (sibling Reset button, never nested inside label) */}
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span
          id={labelId}
          className="flex items-center gap-1.5 text-xs font-black uppercase text-black"
        >
          {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
          {label}
        </span>
        {value !== "ALL" && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange("ALL");
            }}
            aria-label={`Reset filter ${label}`}
            className="rounded px-1 text-[10px] font-bold text-slate-700 hover:bg-[#FFD1D1] hover:text-black underline transition-colors"
          >
            Reset
          </button>
        )}
      </div>

      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-labelledby={labelId}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-activedescendant={activeDescendantId}
        onClick={() => (isOpen ? closeDropdown(false) : openDropdown())}
        onKeyDown={handleTriggerKeyDown}
        className={`w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] flex items-center justify-between gap-2 transition hover:bg-slate-50 focus:bg-[#FFF385] text-left ${
          isOpen ? "ring-2 ring-black bg-[#FFF385]" : ""
        }`}
      >
        <span className="truncate">
          {value === "ALL" ? (
            <span className="text-slate-700">{allOptionLabel}</span>
          ) : selectedOption ? (
            <span>
              {selectedOption.badge && (
                <span className="mr-1.5 px-1.5 py-0.5 rounded border border-black bg-[#93C5FD] text-[10px] font-black text-black">
                  {selectedOption.badge}
                </span>
              )}
              {selectedOption.label}
              {selectedOption.subLabel && (
                <span className="text-slate-700 text-[11px] ml-1 font-medium">
                  - {selectedOption.subLabel}
                </span>
              )}
            </span>
          ) : (
            <span className="text-slate-600">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 stroke-[2.5] transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Floating Dropdown Menu */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 z-50 rounded-xl border-[3px] border-black bg-[#FFFDF5] shadow-[6px_6px_0px_0px_#000] overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          {/* Search Box Header */}
          <div className="p-2 border-b-2 border-black bg-[#F4F0EA]">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-700"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => updateSearch(e.target.value)}
                onKeyDown={handleNavigationKeyDown}
                aria-label={`Cari ${label}`}
                aria-controls={listboxId}
                aria-activedescendant={activeDescendantId}
                placeholder="Ketik untuk mencari..."
                className="w-full rounded-md border-2 border-black bg-white pl-8 pr-7 py-1.5 text-xs font-bold text-black placeholder:text-slate-600 shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    updateSearch("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-2 p-0.5 text-slate-700 hover:text-black"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Options List */}
          <div
            id={listboxId}
            role="listbox"
            aria-labelledby={labelId}
            className="max-h-56 overflow-y-auto p-1.5 space-y-1"
          >
            {visibleItems.length === 0 ? (
              <div
                role="status"
                className="py-4 text-center text-xs font-bold text-slate-700"
              >
                Tidak ada hasil yang cocok dengan &quot;{search}&quot;
              </div>
            ) : (
              visibleItems.map((item, index) => {
                const isSelected = value === item.value;
                const isHighlighted = index === safeHighlightedIndex;
                const optionId = getOptionId(index);

                return (
                  <button
                    key={item.value}
                    ref={(el) => {
                      optionRefs.current[index] = el;
                    }}
                    id={optionId}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    onClick={() => handleSelect(item.value)}
                    className={`w-full flex items-center justify-between p-2 rounded-lg text-xs font-bold transition text-left border ${
                      isSelected
                        ? `bg-[#FFE600] border-black font-black text-black ${
                            isHighlighted ? "ring-1 ring-black" : ""
                          }`
                        : isHighlighted
                          ? "bg-[#FFF385] border-black text-black"
                          : "border-transparent text-black hover:border-black hover:bg-[#FFF385]"
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate pr-2">
                      {item.badge && (
                        <span className="shrink-0 px-1.5 py-0.5 rounded border border-black bg-[#93C5FD] text-[10px] font-black text-black">
                          {item.badge}
                        </span>
                      )}
                      <span className="truncate">
                        <span className={item.value === "ALL" ? "font-bold" : "font-black"}>
                          {item.label}
                        </span>
                        {item.subLabel && (
                          <span className="text-slate-700 font-medium ml-1.5">
                            ({item.subLabel})
                          </span>
                        )}
                      </span>
                    </div>
                    {isSelected && (
                      <Check
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 stroke-[3] text-black"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
