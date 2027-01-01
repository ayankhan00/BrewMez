alter table brands add column theme text not null default 'forest'
  check (theme in ('forest', 'espresso', 'coast', 'night'));
