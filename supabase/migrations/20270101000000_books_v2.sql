-- SimplySpent v2: books, transfers, reconciliation, categories, budgets, Telegram.
-- Additive only, so the previous app version keeps working.

create table public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  code text not null check (code ~ '^[a-z0-9_-]{1,20}$'),
  type text not null default 'bank' check (type in ('bank','cash','card','wallet')),
  opening_balance numeric(14,2) not null default 0,
  color text not null default '#6366f1' check (color ~ '^#[0-9a-fA-F]{6}$'),
  is_default boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, code)
);
create unique index books_one_default on public.books(user_id) where is_default;

create table public.categories (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  type public.transaction_type not null,
  icon text not null default '🏷️',
  keywords text[] not null default '{}',
  unique (user_id, type, name)
);

create table public.budgets (
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null,
  amount numeric(14,2) not null check (amount > 0),
  primary key (user_id, category)
);

create table public.transfers (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  from_book_id uuid not null,
  to_book_id uuid not null,
  amount numeric(14,2) not null check (amount > 0),
  notes text,
  transfer_date timestamptz not null default now(),
  source text not null default 'app',
  created_at timestamptz not null default now(),
  check (from_book_id <> to_book_id),
  foreign key (from_book_id, user_id) references public.books(id, user_id),
  foreign key (to_book_id, user_id) references public.books(id, user_id)
);
create index transfers_user_date on public.transfers(user_id, transfer_date desc);
create index transfers_from on public.transfers(from_book_id);
create index transfers_to on public.transfers(to_book_id);

create table public.reconciliations (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  book_id uuid not null,
  statement_date date not null,
  actual_balance numeric(14,2) not null,
  computed_balance numeric(14,2) not null,
  adjustment numeric(14,2) not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  foreign key (book_id, user_id) references public.books(id, user_id) on delete cascade
);
create index reconciliations_book on public.reconciliations(book_id, statement_date desc);

create or replace function public.seed_user_defaults(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.books (user_id, name, code, type, is_default)
  select p_user, 'Main', 'main', 'bank', true
  where not exists (select 1 from public.books where user_id = p_user);

  insert into public.categories (user_id, name, type, icon, keywords)
  select p_user, v.name, v.type::public.transaction_type, v.icon, v.keywords
  from (values
    ('Food & Dining','EXPENSE','🍔',array['food','lunch','dinner','breakfast','snacks','chai','coffee','swiggy','zomato','restaurant']),
    ('Transportation','EXPENSE','🚕',array['transport','petrol','fuel','diesel','uber','ola','cab','auto','metro','bus','parking']),
    ('Shopping','EXPENSE','🛍️',array['shopping','amazon','flipkart','clothes','myntra']),
    ('Entertainment','EXPENSE','🎬',array['movie','fun','game','party']),
    ('Healthcare','EXPENSE','💊',array['health','medicine','doctor','pharmacy','hospital','gym']),
    ('Utilities','EXPENSE','💡',array['bill','electricity','water','wifi','internet','recharge','mobile','gas']),
    ('Rent/Mortgage','EXPENSE','🏠',array['rent','emi','maintenance']),
    ('Insurance','EXPENSE','🛡️',array['insurance','premium']),
    ('Education','EXPENSE','📚',array['education','course','book','fees']),
    ('Travel','EXPENSE','✈️',array['travel','flight','train','hotel','trip']),
    ('Subscriptions','EXPENSE','🔁',array['subscription','netflix','spotify','prime','hotstar']),
    ('Other','EXPENSE','📦',array['other','misc']),
    ('Salary','INCOME','💼',array['salary']),
    ('Freelance','INCOME','🧑‍💻',array['freelance']),
    ('Investment','INCOME','📈',array['investment','dividend','interest']),
    ('Business','INCOME','🏢',array['business','sales']),
    ('Gift','INCOME','🎁',array['gift']),
    ('Refund','INCOME','↩️',array['refund','cashback']),
    ('Bonus','INCOME','✨',array['bonus']),
    ('Other','INCOME','💰',array['other','misc'])
  ) as v(name, type, icon, keywords)
  on conflict (user_id, type, name) do nothing;
end $$;

create or replace function public.handle_new_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.seed_user_defaults(new.id);
  return new;
end $$;
create trigger on_profile_created after insert on public.profiles
  for each row execute function public.handle_new_profile();

select public.seed_user_defaults(id) from public.profiles;

-- Transactions belong to a book. Old clients send none, so a trigger fills it.
alter table public.transactions
  add column book_id uuid,
  add column source text not null default 'app',
  add column created_at timestamptz not null default now();

update public.transactions t set book_id = b.id
from public.books b where b.user_id = t.user_id and b.is_default;

create or replace function public.set_default_transaction_book()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.book_id is null then
    select id into new.book_id from public.books
    where user_id = new.user_id
    order by is_default desc, (archived_at is null) desc, created_at limit 1;
  end if;
  return new;
end $$;
create trigger transactions_default_book before insert or update on public.transactions
  for each row execute function public.set_default_transaction_book();

alter table public.transactions
  alter column book_id set not null,
  add constraint transactions_book_owner_fkey foreign key (book_id, user_id) references public.books(id, user_id),
  add constraint transactions_amount_positive check (amount > 0);
create index transactions_book on public.transactions(book_id);
create index transactions_user_date on public.transactions(user_id, transaction_date desc, id desc);

-- Sharing can be limited to one book; null means all books, as before.
alter table public.shared_access
  add column book_id uuid,
  add constraint shared_access_book_owner_fkey foreign key (book_id, owner_user_id)
    references public.books(id, user_id) on delete cascade;
alter table public.shared_access drop constraint if exists shared_access_owner_user_id_viewer_user_id_key;
create unique index shared_access_all_books on public.shared_access(owner_user_id, viewer_user_id) where book_id is null;
create unique index shared_access_per_book on public.shared_access(owner_user_id, viewer_user_id, book_id) where book_id is not null;

drop policy "Users can view shared transactions" on public.transactions;
create policy "Users can view shared transactions" on public.transactions for select to authenticated
  using (exists (
    select 1 from public.shared_access s
    where s.viewer_user_id = (select auth.uid())
      and s.owner_user_id = transactions.user_id
      and (s.book_id is null or s.book_id = transactions.book_id)
  ));

drop policy "Profiles are viewable by everyone" on public.profiles;
create policy "Signed-in users can view profiles" on public.profiles for select to authenticated using (true);

alter table public.books enable row level security;
alter table public.categories enable row level security;
alter table public.budgets enable row level security;
alter table public.transfers enable row level security;
alter table public.reconciliations enable row level security;

create policy "own books select" on public.books for select to authenticated using (user_id = (select auth.uid()));
create policy "own books insert" on public.books for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own books update" on public.books for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own books delete" on public.books for delete to authenticated
  using (user_id = (select auth.uid()) and not is_default);
create policy "own categories" on public.categories for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own budgets" on public.budgets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own transfers" on public.transfers for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own reconciliations" on public.reconciliations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.book_balances(p_user uuid default auth.uid(), p_as_of date default null)
returns table (
  id uuid, name text, code text, type text, color text, opening_balance numeric,
  is_default boolean, archived_at timestamptz, balance numeric, entry_count bigint
) language sql stable security invoker set search_path = '' as $$
  select b.id, b.name, b.code, b.type, b.color, b.opening_balance, b.is_default, b.archived_at,
    b.opening_balance
    + coalesce((select sum(case when t.transaction_type = 'INCOME' then t.amount else -t.amount end)
        from public.transactions t where t.book_id = b.id
        and (p_as_of is null or (t.transaction_date at time zone 'UTC')::date <= p_as_of)), 0)
    + coalesce((select sum(case when x.to_book_id = b.id then x.amount else -x.amount end)
        from public.transfers x where (x.to_book_id = b.id or x.from_book_id = b.id)
        and (p_as_of is null or (x.transfer_date at time zone 'UTC')::date <= p_as_of)), 0)
    + coalesce((select sum(r.adjustment) from public.reconciliations r where r.book_id = b.id
        and (p_as_of is null or r.statement_date <= p_as_of)), 0),
    (select count(*) from public.transactions t where t.book_id = b.id)
  from public.books b where b.user_id = p_user
  order by b.is_default desc, b.created_at, b.name
$$;

create or replace function public.reconcile_book(
  p_book uuid, p_actual numeric, p_date date, p_apply boolean, p_notes text default null)
returns public.reconciliations language plpgsql security invoker set search_path = '' as $$
declare v_computed numeric; v_row public.reconciliations;
begin
  select b.balance into v_computed from public.book_balances(auth.uid(), p_date) b where b.id = p_book;
  if v_computed is null then raise exception 'Book not found'; end if;
  insert into public.reconciliations (user_id, book_id, statement_date, actual_balance, computed_balance, adjustment, notes)
  values (auth.uid(), p_book, p_date, p_actual, v_computed,
          case when p_apply then p_actual - v_computed else 0 end, p_notes)
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.set_default_book(p_book uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.books where id = p_book and user_id = auth.uid()) then
    raise exception 'Book not found';
  end if;
  update public.books set is_default = false where user_id = auth.uid() and is_default;
  update public.books set is_default = true, archived_at = null where id = p_book;
end $$;

-- Telegram. Only the server (secret key) reads pending entries and update ids.
create table public.telegram_links (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  chat_id bigint not null unique,
  linked_at timestamptz not null default now()
);
create table public.telegram_link_codes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null unique,
  expires_at timestamptz not null
);
create table public.telegram_pending (
  id bigserial primary key,
  chat_id bigint not null,
  draft jsonb not null,
  created_at timestamptz not null default now()
);
create table public.telegram_updates (
  update_id bigint primary key,
  created_at timestamptz not null default now()
);
alter table public.telegram_links enable row level security;
alter table public.telegram_link_codes enable row level security;
alter table public.telegram_pending enable row level security;
alter table public.telegram_updates enable row level security;
create policy "own telegram link select" on public.telegram_links for select to authenticated using (user_id = (select auth.uid()));
create policy "own telegram link delete" on public.telegram_links for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.create_telegram_code()
returns text language plpgsql security definer set search_path = '' as $$
declare v_code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 20);
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into public.telegram_link_codes (user_id, code, expires_at)
  values (auth.uid(), v_code, now() + interval '10 minutes')
  on conflict (user_id) do update set code = excluded.code, expires_at = excluded.expires_at;
  return v_code;
end $$;

-- New tables need explicit Data API grants.
revoke all on public.books, public.categories, public.budgets, public.transfers, public.reconciliations,
  public.telegram_links, public.telegram_link_codes, public.telegram_pending, public.telegram_updates
  from anon, authenticated;
grant select, insert, update, delete on public.books, public.categories, public.budgets,
  public.transfers, public.reconciliations to authenticated;
grant select, delete on public.telegram_links to authenticated;
grant all on public.books, public.categories, public.budgets, public.transfers, public.reconciliations,
  public.telegram_links, public.telegram_link_codes, public.telegram_pending, public.telegram_updates to service_role;
grant usage, select on sequence public.categories_id_seq, public.transfers_id_seq,
  public.reconciliations_id_seq to authenticated, service_role;
grant usage, select on sequence public.telegram_pending_id_seq to service_role;

-- Functions: nothing is callable anonymously.
alter function public.handle_new_user() set search_path = '';
revoke execute on function public.handle_new_user(), public.handle_new_profile(),
  public.set_default_transaction_book(), public.seed_user_defaults(uuid),
  public.book_balances(uuid, date), public.reconcile_book(uuid, numeric, date, boolean, text),
  public.set_default_book(uuid), public.create_telegram_code()
  from public, anon, authenticated;
grant execute on function public.book_balances(uuid, date) to authenticated, service_role;
grant execute on function public.reconcile_book(uuid, numeric, date, boolean, text),
  public.set_default_book(uuid), public.create_telegram_code() to authenticated;
