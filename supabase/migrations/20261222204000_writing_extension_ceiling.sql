-- Only a server administrator can grant an extension for one account/day.
-- No standing grant, change to the default or reset of existing reservations.
alter table public.student_writing_usage
  drop constraint student_writing_usage_extra_attempts_check,
  add constraint student_writing_usage_extra_attempts_check check (extra_attempts between 0 and 100);
