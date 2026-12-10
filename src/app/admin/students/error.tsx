"use client";

export default function StudentsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="admin-content admin-students" aria-labelledby="student-error-title">
      <section className="admin-student-error" role="alert">
        <p className="admin-eyebrow">Administration / Students</p>
        <h1 id="student-error-title">Student information is unavailable</h1>
        <p>The directory could not be loaded. Please try again in a moment.</p>
        <button type="button" onClick={reset}>Try again</button>
      </section>
    </main>
  );
}
