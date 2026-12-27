create index review_request_student on manuscript_review.requests(student);
create index review_assignment_manager on manuscript_review.assignments(manager);
create index review_assignment_changed_by on manuscript_review.assignments(changed_by);
create index review_assignment_project on manuscript_review.assignments(project_id);
