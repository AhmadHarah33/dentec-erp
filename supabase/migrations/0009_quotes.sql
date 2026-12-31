-- Quotes: an offer to a customer that may become an invoice. Kept apart from
-- sales_invoices, so an offer never counts as a sale, a debt or stock.
begin;

create table erp.quotes (
  id             text primary key,
  number         text not null unique,
  date           date not null,
  valid_until    date not null,
  customer_id    text not null references erp.customers (id) deferrable initially deferred,
  warehouse_id   text not null references erp.warehouses (id) deferrable initially deferred,
  currency       text not null,
  fx_rate        numeric not null default 1 check (fx_rate > 0),
  status         text not null check (status in ('draft','sent','accepted','declined')),
  discount_kind  text not null check (discount_kind in ('percent','amount')),
  discount_value numeric not null default 0,
  notes          text not null default '',
  -- The invoice made from it. One quote makes one invoice.
  invoice_id     text unique references erp.sales_invoices (id) on delete set null deferrable initially deferred,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index quotes_customer_idx on erp.quotes (customer_id);

create table erp.quote_lines (
  id               text primary key,
  quote_id         text not null references erp.quotes (id) on delete cascade deferrable initially deferred,
  position         integer not null,
  item_id          text references erp.items (id) deferrable initially deferred,
  description      text not null default '',
  qty              numeric not null check (qty > 0),
  unit_price       numeric not null default 0,
  discount_percent numeric not null default 0,
  tax_rate         numeric not null default 0
);
create index quote_lines_quote_idx on erp.quote_lines (quote_id, position);

-- As in 0001: version triggers, RLS and grants.
do $$
declare
  t text;
begin
  foreach t in array array['quotes','quote_lines'] loop
    execute format(
      'create trigger %I after insert or update or delete on erp.%I
         for each statement execute function erp.bump_version()',
      t || '_bump_version', t);
    insert into erp.table_versions (table_name, version) values (t, 0);

    execute format('alter table erp.%I enable row level security', t);
    execute format(
      'create policy %I on erp.%I for all to dentec_app using (true) with check (true)',
      t || '_app', t);
    execute format('revoke all on erp.%I from public', t);
    execute format('grant select, insert, update, delete on erp.%I to dentec_app', t);
  end loop;
end $$;

commit;
