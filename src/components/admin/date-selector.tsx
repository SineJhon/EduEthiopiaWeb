"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: CURRENT_YEAR - 2019 }, (_, i) => CURRENT_YEAR - i);

function parseIso(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) };
}

function toIso(year: number, monthIndex: number, day: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatDisplay(value: string) {
  const p = parseIso(value);
  if (!p) return "";
  return `${SHORT_MONTHS[p.month]} ${p.day}, ${p.year}`;
}

export function DateSelector({
  label,
  name,
  value,
  onChange,
}: {
  label: string;
  name?: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const initial = parseIso(value);
  const today = new Date();
  const [viewYear, setViewYear] = useState(initial?.year ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial?.month ?? today.getMonth());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const p = parseIso(value);
    if (p) {
      setViewYear(p.year);
      setViewMonth(p.month);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function selectDay(day: number) {
    onChange(toIso(viewYear, viewMonth, day));
    setOpen(false);
  }

  function selectToday() {
    const now = new Date();
    onChange(toIso(now.getFullYear(), now.getMonth(), now.getDate()));
    setOpen(false);
  }

  function clearDate(event?: React.MouseEvent) {
    event?.stopPropagation();
    onChange("");
    setOpen(false);
  }

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
  const selected = parseIso(value);
  const displayText = formatDisplay(value);

  return (
    <div className="admin-date-field" ref={containerRef}>
      <span className="admin-date-label">{label}</span>
      {name && <input type="hidden" name={name} value={value} />}
      <div className="admin-date-trigger-wrap">
        <button
          type="button"
          className={`admin-date-trigger${open ? " is-open" : ""}`}
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="dialog"
        >
          <Calendar size={14} className="admin-date-trigger-icon" aria-hidden="true" />
          <span className={displayText ? "admin-date-trigger-value" : "admin-date-trigger-placeholder"}>
            {displayText || "Select date"}
          </span>
        </button>
        {value && (
          <button
            type="button"
            className="admin-student-date-clear"
            onClick={clearDate}
            aria-label={`Clear ${label.toLowerCase()}`}
            title="Clear date"
          >
            <X size={13} aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div className="admin-date-popover" role="dialog" aria-label={`Choose ${label.toLowerCase()}`}>
          <div className="admin-cal-head">
            <button type="button" className="admin-cal-nav" onClick={prevMonth} aria-label="Previous month">
              <ChevronLeft size={14} aria-hidden="true" />
            </button>
            <div className="admin-cal-title">
              <span>{MONTHS[viewMonth]}</span>
              <select
                aria-label="Year"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
              >
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className="admin-cal-nav" onClick={nextMonth} aria-label="Next month">
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="admin-cal-weekdays" aria-hidden="true">
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>

          <div className="admin-cal-grid">
            {Array.from({ length: firstWeekday }, (_, i) => (
              <span key={`empty-${i}`} />
            ))}
            {Array.from({ length: totalDays }, (_, i) => {
              const day = i + 1;
              const isSelected =
                selected?.year === viewYear &&
                selected?.month === viewMonth &&
                selected?.day === day;
              const isToday =
                today.getFullYear() === viewYear &&
                today.getMonth() === viewMonth &&
                today.getDate() === day;
              return (
                <button
                  key={day}
                  type="button"
                  className={`admin-cal-day${isSelected ? " is-selected" : ""}${isToday ? " is-today" : ""}`}
                  onClick={() => selectDay(day)}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="admin-cal-foot">
            <button type="button" onClick={selectToday}>Today</button>
            {value && <button type="button" onClick={() => clearDate()}>Clear</button>}
          </div>
        </div>
      )}
    </div>
  );
}
