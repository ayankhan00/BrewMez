-- migration 008: keep order lines and their options in the order the customer chose them.
-- Ids are random UUIDs, so sorting by id shuffled the lines. Older rows keep position 0.

alter table order_items add column position int not null default 0;
alter table order_item_options add column position int not null default 0;
