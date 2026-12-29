-- Clear all test payment requests, review history, rejection notices, and entitlements.

delete from public.student_entitlements;
delete from public.payment_review_history;
delete from public.student_payment_rejections;
delete from public.payment_requests;
