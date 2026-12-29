"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search, UsersRound } from "lucide-react";
import type { StudentDirectoryResult } from "@/lib/admin/students";

function directoryHref(page: number, search: string) {
  const query = new URLSearchParams();
  if (search) query.set("search", search);
  query.set("page", String(page));
  return `/admin/students?${query.toString()}`;
}

function formatRegistrationDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value));
}

export function StudentDirectory({
  directory,
  search,
}: {
  directory: StudentDirectoryResult;
  search: string;
}) {
  const router = useRouter();
  const [searchValue, setSearchValue] = useState(search);
  const isFirstRender = useRef(true);

  useEffect(() => {
    setSearchValue(search);
  }, [search]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const trimmed = searchValue.trim();
    if (trimmed === search) return;

    const timer = window.setTimeout(() => {
      router.replace(directoryHref(1, trimmed), { scroll: false });
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchValue, search, router]);

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(directoryHref(1, searchValue.trim()));
  }

  const pageCount = Math.max(Math.ceil(directory.total_count / directory.page_size), 1);
  const firstResult = directory.total_count === 0 ? 0 : (directory.page - 1) * directory.page_size + 1;
  const lastResult = Math.min(directory.page * directory.page_size, directory.total_count);
  const hasSearch = Boolean(search);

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
            <span>{hasSearch ? "Matching students" : "Total students"}</span>
          </div>
        </div>
      </header>

      <section className="admin-student-directory-panel" aria-label="Student directory results">
        <form className="admin-student-search-bar admin-university-search-bar" action="/admin/students" method="get" onSubmit={handleSearchSubmit}>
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
          {hasSearch && <Link className="admin-student-clear-link" href="/admin/students">Clear</Link>}
        </form>

        {directory.items.length === 0 ? (
          <div className="admin-student-empty" role="status">
            <span className="admin-student-empty-mark" aria-hidden="true">—</span>
            <h2>{hasSearch ? "No matching students" : "No students registered yet"}</h2>
            <p>{hasSearch ? "Try another search term or clear your search." : "Student profiles will appear here after registration."}</p>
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
                  <Link href={directoryHref(directory.page - 1, search)}>Previous</Link>
                ) : (
                  <span aria-disabled="true">Previous</span>
                )}
                <span className="admin-student-page-count">Page {directory.page} of {pageCount}</span>
                {directory.page < pageCount ? (
                  <Link href={directoryHref(directory.page + 1, search)}>Next</Link>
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
