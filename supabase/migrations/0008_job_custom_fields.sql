-- Values of the fields the owner adds to the repair card. The fields
-- themselves (names, types, order) live in erp.settings; a job keeps only
-- what was filled in, keyed by field id. Null means none.
begin;

alter table erp.service_jobs add column custom jsonb;

commit;
