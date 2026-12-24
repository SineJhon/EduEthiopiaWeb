"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search, UsersRound } from "lucide-react";
import { DateSelector } from "@/components/admin/date-selector";
import type { StudentDirectoryResult } from "@/lib/admin/students";

type UniversityOption = { id: string; name: string };
type StudentFilters = { from: string; to: string; access: string };

function directoryHref(
  page: number,
  search: string,
  universityId: string,
  filters: StudentFilters,
) {
  const query = new URLSearchParams();
  if (search) query.set("search", search);
  if (universityId) query.set("university", universityId);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  if (filters.access && filters.access !== "all") query.set("access", filters.access);
  query.set("page", String(page));
  return `/admin/students?${query.toString()}`;
}

function formatRegistrationDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value));
}

export function StudentDirectory({
  directory,
  search,
  universityId,
  universities,
  filters,
}: {
  directory: StudentDirectoryResult;
  search: string;
  universityId: string;
  universities: UniversityOption[];
  filters: StudentFilters;
}) {
  const router = useRouter();
  const [searchValue, setSearchValue] = useState(search);
  const [universityValue, setUniversityValue] = useState(universityId);
  const [fromValue, setFromValue] = useState(filters.from);
  const [toValue, setToValue] = useState(filters.to);
  const [accessValue, setAccessValue] = useState(filters.access);
  const isFirstRender = useRef(true);

  useEffect(() => {
    setSearchValue(search);
    setUniversityValue(universityId);
    setFromValue(filters.from);
    setToValue(filters.to);
    setAccessValue(filters.access);
  }, [search, universityId, filters.from, filters.to, filters.access]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const trimmed = searchValue.trim();
    if (trimmed === search) return;

    const timer = window.setTimeout(() => {
      router.replace(
        directoryHref(1, trimmed, universityId, filters),
        { scroll: false },
      );
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchValue, search, universityId, filters, router]);

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(directoryHref(1, searchValue.trim(), universityId, filters));
  }

  function handleFilterSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(
      directoryHref(1, searchValue.trim(), universityValue, {
        from: fromValue,
        to: toValue,
        access: accessValue,
      }),
    );
  }

  const pageCount = Math.max(Math.ceil(directory.total_count / directory.page_size), 1);
  const firstResult = directory.total_count === 0 ? 0 : (directory.page - 1) * directory.page_size + 1;
  const lastResult = Math.min(directory.page * directory.page_size, directory.total_count);
  const hasActiveFilters = Boolean(
    search || universityId || filters.from || filters.to || (filters.access && filters.access !== "all"),
  );

  return (
    <main className="admin-content admin-students" aria-labelledby="student-directory-title">
      <header className="admin-students-heading">
        <div>
          <p className="admin-eyebrow">Administration / Students</p>
          <h1 id="student-directory-title">Student directory</h1>
          <p>Browse registered student profiles and their university details.</p>
        </div>
        <div className="admin-students-count" aria-live="polite">
          <span className="admin-students-count-icon" aria-hidden="true">
            <UsersRound size={18} />
          </span>
          <div>
            <strong>{new Intl.NumberFormat("en").format(directory.total_count)}</strong>
            <span>{hasActiveFilters ? "Matching students" : "Total students"}</span>
          </div>
        </div>
      </header>

      <section className="admin-student-directory-panel" aria-label="Student directory results">
        <form className="admin-student-search-bar" action="/admin/students" method="get" onSubmit={handleSearchSubmit}>
          <div className="admin-student-search">
            <label htmlFor="admin-student-search-input">Search students</label>
            <div className="admin-student-search-box">
              <input
                id="admin-student-search-input"
                type="search"
                name="search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                maxLength={100}
                placeholder="Search by name or email..."
                autoComplete="off"
              />
              <button className="admin-student-search-button" type="submit" aria-label="Search students">
                <Search size={15} aria-hidden="true" />
                <span>Search</span>
              </button>
            </div>
          </div>
        </form>

        <form className="admin-student-filters" action="/admin/students" method="get" onSubmit={handleFilterSubmit}>
          <label className="admin-student-university-filter">
            <span>University</span>
            <select
              name="university"
              value={universityValue}
              onChange={(e) => setUniversityValue(e.target.value)}
            >
              <option value="">All universities</option>
              {universities.map((university) => (
                <option key={university.id} value={university.id}>
                  {university.name}
                </option>
              ))}
            </select>
          </label>

          <DateSelector label="Registered from" name="from" value={fromValue} onChange={setFromValue} />
          <DateSelector label="Registered to" name="to" value={toValue} onChange={setToValue} />

          <label className="admin-student-access-filter">
            <span>Access type</span>
            <select
              name="access"
              value={accessValue}
              onChange={(e) => setAccessValue(e.target.value)}
            >
              <option value="all">All students</option>
              <option value="with_access">Full access</option>
              <option value="without_access">No access</option>
            </select>
          </label>

          <div className="admin-student-filter-actions">
            <button className="admin-student-filter-button" type="submit">Apply filters</button>
            {hasActiveFilters && <Link className="admin-student-clear-link" href="/admin/students">Clear</Link>}
          </div>
        </form>

        {directory.items.length === 0 ? (
          <div className="admin-student-empty" role="status">
            <span className="admin-student-empty-mark" aria-hidden="true">—</span>
            <h2>{hasActiveFilters ? "No matching students" : "No students registered yet"}</h2>
            <p>{hasActiveFilters ? "Try another search term or filter selection." : "Student profiles will appear here after registration."}</p>
          </div>
        ) : (
          <>
            <div className="admin-student-table-wrap">
              <table className="admin-student-table">
                <caption className="admin-visually-hidden">Registered student profiles</caption>
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col">University</th>
                    <th scope="col">Registered</th>
                    <th scope="col">Access type</th>
                  </tr>
                </thead>
                <tbody>
                  {directory.items.map((student) => (
                    <tr key={student.id}>
                      <th scope="row">
                        <span className="admin-student-name">{student.full_name}</span>
                        <span className="admin-student-email">{student.email}</span>
                      </th>
                      <td>{student.university_name}</td>
                      <td>{formatRegistrationDate(student.created_at)}</td>
                      <td>
                        <span className={`admin-status-pill ${student.has_access ? "status-approved" : "status-archived"}`}>
                          {student.has_access ? "Full access" : "No access"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="admin-student-pagination">
              <p>Showing {firstResult}–{lastResult} of {new Intl.NumberFormat("en").format(directory.total_count)}</p>
              <nav aria-label="Student directory pages">
                {directory.page > 1 ? (
                  <Link href={directoryHref(directory.page - 1, search, universityId, filters)}>Previous</Link>
                ) : (
                  <span aria-disabled="true">Previous</span>
                )}
                <span className="admin-student-page-count">Page {directory.page} of {pageCount}</span>
                {directory.page < pageCount ? (
                  <Link href={directoryHref(directory.page + 1, search, universityId, filters)}>Next</Link>
                ) : (
                  <span aria-disabled="true">Next</span>
                )}
              </nav>
            </footer>
          </>
        )}
      </section>
      <p className="admin-student-privacy-note">Student profiles and entitlement status are shown without authentication credentials.</p>
    </main>
  );
}
