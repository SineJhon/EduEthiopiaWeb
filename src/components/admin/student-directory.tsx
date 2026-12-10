import Link from "next/link";
import type { StudentDirectoryResult } from "@/lib/admin/students";

type UniversityOption = { id: string; name: string };

function directoryHref(page: number, search: string, universityId: string) {
  const query = new URLSearchParams();
  if (search) query.set("search", search);
  if (universityId) query.set("university", universityId);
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
}: {
  directory: StudentDirectoryResult;
  search: string;
  universityId: string;
  universities: UniversityOption[];
}) {
  const pageCount = Math.max(Math.ceil(directory.total_count / directory.page_size), 1);
  const firstResult = directory.total_count === 0 ? 0 : (directory.page - 1) * directory.page_size + 1;
  const lastResult = Math.min(directory.page * directory.page_size, directory.total_count);

  return (
    <main className="admin-content admin-students" aria-labelledby="student-directory-title">
      <header className="admin-students-heading">
        <div>
          <p className="admin-eyebrow">Administration / Students</p>
          <h1 id="student-directory-title">Student directory</h1>
          <p>Browse registered student profiles and their university details.</p>
        </div>
        <div className="admin-students-count" aria-live="polite">
          <strong>{new Intl.NumberFormat("en").format(directory.total_count)}</strong>
          <span>students</span>
        </div>
      </header>

      <section className="admin-student-directory-panel" aria-label="Student directory results">
        <form className="admin-student-filters" action="/admin/students" method="get">
          <label className="admin-student-search">
            <span>Search students</span>
            <input type="search" name="search" defaultValue={search} maxLength={100} placeholder="Name or email" autoComplete="off" />
          </label>
          <label className="admin-student-university-filter">
            <span>University</span>
            <select name="university" defaultValue={universityId}>
              <option value="">All universities</option>
              {universities.map((university) => <option key={university.id} value={university.id}>{university.name}</option>)}
            </select>
          </label>
          <button className="admin-student-filter-button" type="submit">Apply filters</button>
          {(search || universityId) && <Link className="admin-student-clear-link" href="/admin/students">Clear</Link>}
        </form>

        {directory.items.length === 0 ? (
          <div className="admin-student-empty" role="status">
            <span className="admin-student-empty-mark" aria-hidden="true">—</span>
            <h2>{search || universityId ? "No matching students" : "No students registered yet"}</h2>
            <p>{search || universityId ? "Try another search term or university filter." : "Student profiles will appear here after registration."}</p>
          </div>
        ) : (
          <>
            <div className="admin-student-table-wrap">
              <table className="admin-student-table">
                <caption className="admin-visually-hidden">Registered student profiles</caption>
                <thead><tr><th scope="col">Student</th><th scope="col">University</th><th scope="col">Registered</th><th scope="col"><span className="admin-visually-hidden">Details</span></th></tr></thead>
                <tbody>
                  {directory.items.map((student) => (
                    <tr key={student.id}>
                      <th scope="row">
                        <Link className="admin-student-name" href={`/admin/students/${student.id}`}>{student.full_name}</Link>
                        <span className="admin-student-email">{student.email}</span>
                      </th>
                      <td>{student.university_name}</td>
                      <td>{formatRegistrationDate(student.created_at)}</td>
                      <td><Link className="admin-student-detail-link" href={`/admin/students/${student.id}`}>View<span className="admin-visually-hidden"> {student.full_name}</span></Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="admin-student-pagination">
              <p>Showing {firstResult}–{lastResult} of {new Intl.NumberFormat("en").format(directory.total_count)}</p>
              <nav aria-label="Student directory pages">
                {directory.page > 1 ? <Link href={directoryHref(directory.page - 1, search, universityId)}>Previous</Link> : <span aria-disabled="true">Previous</span>}
                <span className="admin-student-page-count">Page {directory.page} of {pageCount}</span>
                {directory.page < pageCount ? <Link href={directoryHref(directory.page + 1, search, universityId)}>Next</Link> : <span aria-disabled="true">Next</span>}
              </nav>
            </footer>
          </>
        )}
      </section>
      <p className="admin-student-privacy-note">This directory is read-only. Profile details shown here are limited to contact, university, and registration information.</p>
    </main>
  );
}
