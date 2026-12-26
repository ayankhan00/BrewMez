import type {
  Category,
  ItemAvailability,
  ItemSize,
  MenuItem,
  MenuOption,
  OptionAvailability,
  OptionGroup,
  Station,
} from '@brewmez/shared';
import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';

interface CategoryRow {
  id: string;
  name: string;
  station: Station;
  sortOrder: number;
  active: boolean;
}

interface SizeRow {
  id: string;
  itemId: string;
  name: string;
  priceMinor: string;
  sortOrder: number;
  isDefault: boolean;
  active: boolean;
}

interface OptionRow {
  id: string;
  groupId: string;
  name: string;
  priceDeltaMinor: string;
  sortOrder: number;
  active: boolean;
}

interface GroupRow {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  active: boolean;
}

interface ItemRow {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  active: boolean;
}

function toSize(row: SizeRow): ItemSize {
  return { ...row, priceMinor: Number(row.priceMinor) };
}

function toOption(row: OptionRow): MenuOption {
  return { ...row, priceDeltaMinor: Number(row.priceDeltaMinor) };
}

const CATEGORY_FIELDS = 'id, name, station, sort_order as "sortOrder", active';
const SIZE_FIELDS =
  'id, item_id as "itemId", name, price_minor as "priceMinor", sort_order as "sortOrder", is_default as "isDefault", active';
const OPTION_FIELDS =
  'id, group_id as "groupId", name, price_delta_minor as "priceDeltaMinor", sort_order as "sortOrder", active';
const GROUP_FIELDS = 'id, name, min_select as "minSelect", max_select as "maxSelect", sort_order as "sortOrder", active';
const ITEM_FIELDS =
  'id, category_id as "categoryId", name, description, image_url as "imageUrl", sort_order as "sortOrder", active';

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export async function listCategories(brandId: string): Promise<Category[]> {
  const { rows } = await pool.query<CategoryRow>(
    `select ${CATEGORY_FIELDS} from categories
     where brand_id = $1 order by sort_order, name`,
    [brandId],
  );
  return rows;
}

export async function findCategory(brandId: string, id: string): Promise<Category | null> {
  const { rows } = await pool.query<CategoryRow>(
    `select ${CATEGORY_FIELDS} from categories where brand_id = $1 and id = $2`,
    [brandId, id],
  );
  return rows[0] ?? null;
}

export async function insertCategory(
  client: PoolClient,
  brandId: string,
  input: { name: string; station: Station },
): Promise<Category> {
  const { rows } = await client.query<CategoryRow>(
    `insert into categories (brand_id, name, station, sort_order)
     values ($1, $2, $3,
       (select coalesce(max(sort_order) + 1, 0) from categories where brand_id = $1))
     returning ${CATEGORY_FIELDS}`,
    [brandId, input.name, input.station],
  );
  return rows[0]!;
}

export async function saveCategory(
  client: PoolClient,
  brandId: string,
  category: Category,
): Promise<void> {
  await client.query(
    `update categories set name = $3, station = $4, active = $5, updated_at = now()
     where brand_id = $1 and id = $2`,
    [brandId, category.id, category.name, category.station, category.active],
  );
}

export async function setCategorySortOrders(
  client: PoolClient,
  brandId: string,
  ids: string[],
): Promise<number> {
  let updated = 0;
  for (const [index, id] of ids.entries()) {
    const result = await client.query(
      `update categories set sort_order = $3, updated_at = now()
       where brand_id = $1 and id = $2`,
      [brandId, id, index],
    );
    updated += result.rowCount ?? 0;
  }
  return updated;
}

// ---------------------------------------------------------------------------
// Items and sizes
// ---------------------------------------------------------------------------

export async function listItems(brandId: string): Promise<MenuItem[]> {
  const [items, sizes, groups, options, links] = await Promise.all([
    pool.query<ItemRow>(
      `select ${ITEM_FIELDS} from items where brand_id = $1 order by sort_order, name`,
      [brandId],
    ),
    pool.query<SizeRow>(
      `select ${SIZE_FIELDS} from item_sizes where brand_id = $1 order by sort_order, name`,
      [brandId],
    ),
    pool.query<GroupRow>(
      `select ${GROUP_FIELDS} from option_groups where brand_id = $1 order by sort_order, name`,
      [brandId],
    ),
    pool.query<OptionRow>(
      `select ${OPTION_FIELDS} from options where brand_id = $1 order by sort_order, name`,
      [brandId],
    ),
    pool.query<{ itemId: string; groupId: string }>(
      `select iog.item_id as "itemId", iog.group_id as "groupId"
       from item_option_groups iog join items i on i.id = iog.item_id
       where i.brand_id = $1 order by iog.sort_order`,
      [brandId],
    ),
  ]);

  const optionsByGroup = new Map<string, MenuOption[]>();
  for (const row of options.rows) {
    const list = optionsByGroup.get(row.groupId) ?? [];
    list.push(toOption(row));
    optionsByGroup.set(row.groupId, list);
  }

  const groupById = new Map<string, OptionGroup>();
  for (const row of groups.rows) {
    groupById.set(row.id, { ...row, options: optionsByGroup.get(row.id) ?? [] });
  }

  const groupsByItem = new Map<string, OptionGroup[]>();
  for (const link of links.rows) {
    const group = groupById.get(link.groupId);
    if (!group) continue;
    const list = groupsByItem.get(link.itemId) ?? [];
    list.push(group);
    groupsByItem.set(link.itemId, list);
  }

  const sizesByItem = new Map<string, ItemSize[]>();
  for (const row of sizes.rows) {
    const list = sizesByItem.get(row.itemId) ?? [];
    list.push(toSize(row));
    sizesByItem.set(row.itemId, list);
  }

  return items.rows.map((row) => ({
    ...row,
    sizes: sizesByItem.get(row.id) ?? [],
    optionGroups: groupsByItem.get(row.id) ?? [],
  }));
}

export async function findItem(brandId: string, id: string): Promise<MenuItem | null> {
  const items = await listItems(brandId);
  return items.find((item) => item.id === id) ?? null;
}

export async function categoryBelongsToBrand(
  client: PoolClient,
  brandId: string,
  categoryId: string,
): Promise<boolean> {
  const { rowCount } = await client.query(
    'select 1 from categories where brand_id = $1 and id = $2',
    [brandId, categoryId],
  );
  return (rowCount ?? 0) > 0;
}

export async function insertItem(
  client: PoolClient,
  brandId: string,
  input: { name: string; categoryId: string; description?: string; imageUrl?: string },
): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into items (brand_id, category_id, name, description, image_url, sort_order)
     values ($1, $2, $3, $4, $5,
       (select coalesce(max(sort_order) + 1, 0) from items where category_id = $2))
     returning id`,
    [brandId, input.categoryId, input.name, input.description ?? null, input.imageUrl ?? null],
  );
  return rows[0]!.id;
}

export async function saveItem(
  client: PoolClient,
  brandId: string,
  item: MenuItem,
): Promise<void> {
  await client.query(
    `update items set name = $3, category_id = $4, description = $5, image_url = $6,
       active = $7, updated_at = now()
     where brand_id = $1 and id = $2`,
    [
      brandId,
      item.id,
      item.name,
      item.categoryId,
      item.description,
      item.imageUrl,
      item.active,
    ],
  );
}

export async function findSize(brandId: string, id: string): Promise<ItemSize | null> {
  const { rows } = await pool.query<SizeRow>(
    `select ${SIZE_FIELDS} from item_sizes where brand_id = $1 and id = $2`,
    [brandId, id],
  );
  return rows[0] ? toSize(rows[0]) : null;
}

export async function insertSize(
  client: PoolClient,
  brandId: string,
  input: {
    itemId: string;
    name: string;
    priceMinor: number;
    isDefault: boolean;
    sortOrder: number;
  },
): Promise<ItemSize> {
  const { rows } = await client.query<SizeRow>(
    `insert into item_sizes (brand_id, item_id, name, price_minor, is_default, sort_order)
     values ($1, $2, $3, $4, $5, $6) returning ${SIZE_FIELDS}`,
    [
      brandId,
      input.itemId,
      input.name,
      input.priceMinor,
      input.isDefault,
      input.sortOrder,
    ],
  );
  return toSize(rows[0]!);
}

export async function saveSize(client: PoolClient, brandId: string, size: ItemSize): Promise<void> {
  await client.query(
    `update item_sizes set name = $3, price_minor = $4, sort_order = $5,
       is_default = $6, active = $7, updated_at = now()
     where brand_id = $1 and id = $2`,
    [brandId, size.id, size.name, size.priceMinor, size.sortOrder, size.isDefault, size.active],
  );
}

export async function sizeCounts(
  itemId: string,
): Promise<{ active: number; defaults: number }> {
  const { rows } = await pool.query<{ active: number; defaults: number }>(
    `select count(*) filter (where active)::int as active,
            count(*) filter (where is_default)::int as defaults
     from item_sizes where item_id = $1`,
    [itemId],
  );
  return rows[0]!;
}

export async function nextSizeSortOrder(itemId: string): Promise<number> {
  const { rows } = await pool.query<{ next: number }>(
    'select coalesce(max(sort_order) + 1, 0) as next from item_sizes where item_id = $1',
    [itemId],
  );
  return rows[0]!.next;
}

export async function clearOtherDefaults(
  client: PoolClient,
  itemId: string,
  keepSizeId: string | null,
): Promise<void> {
  await client.query(
    `update item_sizes set is_default = false
     where item_id = $1 and ($2::uuid is null or id <> $2) and is_default`,
    [itemId, keepSizeId],
  );
}

export async function insertPriceHistory(
  client: PoolClient,
  input: {
    brandId: string;
    itemSizeId: string;
    oldPriceMinor: number;
    newPriceMinor: number;
    changedBy: string;
  },
): Promise<void> {
  await client.query(
    `insert into price_history
       (brand_id, item_size_id, old_price_minor, new_price_minor, changed_by)
     values ($1, $2, $3, $4, $5)`,
    [
      input.brandId,
      input.itemSizeId,
      input.oldPriceMinor,
      input.newPriceMinor,
      input.changedBy,
    ],
  );
}

export async function validateOptionGroupIds(
  client: PoolClient,
  brandId: string,
  ids: string[],
): Promise<boolean> {
  if (ids.length === 0) return true;
  const { rows } = await client.query<{ id: string }>(
    'select id from option_groups where brand_id = $1 and id = any($2::uuid[])',
    [brandId, ids],
  );
  return rows.length === new Set(ids).size;
}

export async function replaceItemOptionGroups(
  client: PoolClient,
  itemId: string,
  groupIds: string[],
): Promise<void> {
  await client.query('delete from item_option_groups where item_id = $1', [itemId]);
  for (const [index, groupId] of groupIds.entries()) {
    await client.query(
      'insert into item_option_groups (item_id, group_id, sort_order) values ($1, $2, $3)',
      [itemId, groupId, index],
    );
  }
}

// ---------------------------------------------------------------------------
// Option groups and options
// ---------------------------------------------------------------------------

export async function listOptionGroups(brandId: string): Promise<OptionGroup[]> {
  const [groups, options] = await Promise.all([
    pool.query<GroupRow>(
      `select ${GROUP_FIELDS} from option_groups where brand_id = $1 order by sort_order, name`,
      [brandId],
    ),
    pool.query<OptionRow>(
      `select ${OPTION_FIELDS} from options where brand_id = $1 order by sort_order, name`,
      [brandId],
    ),
  ]);

  const optionsByGroup = new Map<string, MenuOption[]>();
  for (const row of options.rows) {
    const list = optionsByGroup.get(row.groupId) ?? [];
    list.push(toOption(row));
    optionsByGroup.set(row.groupId, list);
  }

  return groups.rows.map((row) => ({ ...row, options: optionsByGroup.get(row.id) ?? [] }));
}

export async function findOptionGroup(brandId: string, id: string): Promise<OptionGroup | null> {
  const groups = await listOptionGroups(brandId);
  return groups.find((group) => group.id === id) ?? null;
}

export async function insertOptionGroup(
  client: PoolClient,
  brandId: string,
  input: { name: string; minSelect: number; maxSelect: number; sortOrder: number | null },
): Promise<OptionGroup> {
  const { rows } = await client.query<GroupRow>(
    `insert into option_groups (brand_id, name, min_select, max_select, sort_order)
     values ($1, $2, $3, $4, coalesce($5::int,
       (select coalesce(max(sort_order) + 1, 0) from option_groups where brand_id = $1)))
     returning ${GROUP_FIELDS}`,
    [brandId, input.name, input.minSelect, input.maxSelect, input.sortOrder],
  );
  return { ...rows[0]!, options: [] };
}

export async function saveOptionGroup(
  client: PoolClient,
  brandId: string,
  group: OptionGroup,
): Promise<void> {
  await client.query(
    `update option_groups set name = $3, min_select = $4, max_select = $5,
       sort_order = $6, active = $7
     where brand_id = $1 and id = $2`,
    [brandId, group.id, group.name, group.minSelect, group.maxSelect, group.sortOrder, group.active],
  );
}

export async function findOption(brandId: string, id: string): Promise<MenuOption | null> {
  const { rows } = await pool.query<OptionRow>(
    `select ${OPTION_FIELDS} from options where brand_id = $1 and id = $2`,
    [brandId, id],
  );
  return rows[0] ? toOption(rows[0]) : null;
}

export async function insertOption(
  client: PoolClient,
  brandId: string,
  input: { groupId: string; name: string; priceDeltaMinor: number; sortOrder: number | null },
): Promise<MenuOption> {
  const { rows } = await client.query<OptionRow>(
    `insert into options (brand_id, group_id, name, price_delta_minor, sort_order)
     values ($1, $2, $3, $4, coalesce($5::int,
       (select coalesce(max(sort_order) + 1, 0) from options where group_id = $2)))
     returning ${OPTION_FIELDS}`,
    [brandId, input.groupId, input.name, input.priceDeltaMinor, input.sortOrder],
  );
  return toOption(rows[0]!);
}

export async function saveOption(
  client: PoolClient,
  brandId: string,
  option: MenuOption,
): Promise<void> {
  await client.query(
    `update options set name = $3, price_delta_minor = $4, sort_order = $5, active = $6
     where brand_id = $1 and id = $2`,
    [brandId, option.id, option.name, option.priceDeltaMinor, option.sortOrder, option.active],
  );
}

// ---------------------------------------------------------------------------
// Branch availability (no row means available)
// ---------------------------------------------------------------------------

export async function setItemAvailability(
  client: PoolClient,
  input: { brandId: string; branchId: string; itemId: string; available: boolean; userId: string },
): Promise<boolean> {
  const result = await client.query(
    `insert into branch_item_availability (branch_id, item_id, available, updated_by, updated_at)
     select $1, id, $4, $5, now() from items where brand_id = $2 and id = $3
     on conflict (branch_id, item_id)
     do update set available = excluded.available, updated_by = excluded.updated_by,
       updated_at = now()`,
    [input.branchId, input.brandId, input.itemId, input.available, input.userId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function setOptionAvailability(
  client: PoolClient,
  input: {
    brandId: string;
    branchId: string;
    optionId: string;
    available: boolean;
    userId: string;
  },
): Promise<boolean> {
  const result = await client.query(
    `insert into branch_option_availability (branch_id, option_id, available, updated_by, updated_at)
     select $1, id, $4, $5, now() from options where brand_id = $2 and id = $3
     on conflict (branch_id, option_id)
     do update set available = excluded.available, updated_by = excluded.updated_by,
       updated_at = now()`,
    [input.branchId, input.brandId, input.optionId, input.available, input.userId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listAvailability(
  brandId: string,
  branchId: string,
  search: string,
): Promise<{ items: ItemAvailability[]; options: OptionAvailability[] }> {
  const pattern = `%${search}%`;
  const [items, options] = await Promise.all([
    pool.query<ItemAvailability>(
      `select i.id, i.name, c.name as "categoryName", i.active,
         coalesce(a.available, true) as available
       from items i
       join categories c on c.id = i.category_id
       left join branch_item_availability a on a.item_id = i.id and a.branch_id = $2
       where i.brand_id = $1 and ($3 = '%%' or i.name ilike $3)
       order by c.sort_order, i.sort_order, i.name`,
      [brandId, branchId, pattern],
    ),
    pool.query<OptionAvailability>(
      `select o.id, o.name, g.name as "groupName", o.active,
         coalesce(a.available, true) as available
       from options o
       join option_groups g on g.id = o.group_id
       left join branch_option_availability a on a.option_id = o.id and a.branch_id = $2
       where o.brand_id = $1 and ($3 = '%%' or o.name ilike $3)
       order by g.sort_order, o.sort_order, o.name`,
      [brandId, branchId, pattern],
    ),
  ]);
  return { items: items.rows, options: options.rows };
}
