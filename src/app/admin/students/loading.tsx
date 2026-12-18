export default function StudentsLoading() {
  return (
    <main className="admin-content admin-students" aria-busy="true" aria-label="Loading student directory">
      <div className="admin-student-skeleton-heading"><span /><span /><span /></div>
      <div className="admin-student-skeleton-panel">
        <div className="admin-student-skeleton-filters"><span /><span /><span /></div>
        <div className="admin-student-skeleton-table-head"><span /><span /><span /><span /></div>
        <div className="admin-student-skeleton-row"><span /><span /><span /><span /></div>
        <div className="admin-student-skeleton-row"><span /><span /><span /><span /></div>
        <div className="admin-student-skeleton-row"><span /><span /><span /><span /></div>
      </div>
      <p className="admin-visually-hidden" role="status">Loading student directory</p>
    </main>
  );
}
