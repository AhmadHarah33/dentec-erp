-- Who sold it, who spent it, the cash box, and how far each person has read
-- their notifications.
begin;

alter table erp.sales_invoices add column seller_id text references erp.users (id) on delete set null deferrable initially deferred;
alter table erp.quotes         add column seller_id text references erp.users (id) on delete set null deferrable initially deferred;
alter table erp.expenses       add column spent_by_id text references erp.users (id) on delete set null deferrable initially deferred;

-- Fuel and taxis are most of what a technician spends in a day.
alter table erp.expenses drop constraint expenses_category_check;
alter table erp.expenses add constraint expenses_category_check
  check (category in ('rent','salaries','utilities','shipping','transport','marketing','maintenance','other'));

-- Cash that moves without a payment or an expense: a count of the box, money
-- put in or taken out, one currency changed for another. Cash payments and
-- expenses are NOT repeated here; the balance adds the three together.
create table erp.cash_entries (
  id         text primary key,
  date       date not null,
  kind       text not null check (kind in ('count','in','out','exchange')),
  currency   text not null,
  -- Signed: what it added to the box. For a count, the difference it found.
  amount     numeric not null,
  -- Counts only: what was actually in the box.
  counted    numeric check (counted >= 0),
  -- The two halves of an exchange share one.
  group_id   text,
  note       text not null default '',
  by_id      text references erp.users (id) on delete set null deferrable initially deferred,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cash_entries_date_idx on erp.cash_entries (date);

create trigger cash_entries_bump_version after insert or update or delete on erp.cash_entries
  for each statement execute function erp.bump_version();
insert into erp.table_versions (table_name, version) values ('cash_entries', 0);
alter table erp.cash_entries enable row level security;
create policy cash_entries_app on erp.cash_entries for all to dentec_app using (true) with check (true);
revoke all on erp.cash_entries from public;
grant select, insert, update, delete on erp.cash_entries to dentec_app;

-- Outside the app's data model, like sessions: a personal bookmark, not a record.
create table erp.bell_seen (
  user_id text primary key references erp.users (id) on delete cascade,
  seen_at timestamptz not null default now()
);
alter table erp.bell_seen enable row level security;
create policy bell_seen_app on erp.bell_seen for all to dentec_app using (true) with check (true);
revoke all on erp.bell_seen from public;
grant select, insert, update, delete on erp.bell_seen to dentec_app;

commit;
