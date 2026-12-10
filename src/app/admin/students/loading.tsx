export default function StudentsLoading() {
  return (
    <main className="admin-content admin-students" aria-busy="true" aria-label="Loading student directory">
      <div className="admin-student-skeleton-heading" />
      <div className="admin-student-skeleton-panel"><div className="admin-student-skeleton-filters" /><div className="admin-student-skeleton-row" /><div className="admin-student-skeleton-row" /><div className="admin-student-skeleton-row" /></div>
      <p className="admin-visually-hidden" role="status">Loading student information…</p>
    </main>
  );
}
