import type { Category, MenuItem, OptionGroup } from '@brewmez/shared';
import {
  addItemSizeRequestSchema,
  createCategoryRequestSchema,
  createItemRequestSchema,
  createOptionGroupRequestSchema,
  createOptionRequestSchema,
  updateCategoryRequestSchema,
  updateItemRequestSchema,
  updateItemSizeRequestSchema,
  updateOptionGroupRequestSchema,
  updateOptionRequestSchema,
} from '@brewmez/shared';
import type { z } from 'zod';
import { writeAudit } from '../../audit.js';
import { withTransaction } from '../../db/tx.js';
import { ApiError } from '../../middleware/error.js';
import { notifyBranch, notifyBranchDevices } from '../../realtime/notify.js';
import * as repository from './repository.js';

type CreateCategoryInput = z.infer<typeof createCategoryRequestSchema>;
type UpdateCategoryInput = z.infer<typeof updateCategoryRequestSchema>;
type CreateItemInput = z.infer<typeof createItemRequestSchema>;
type UpdateItemInput = z.infer<typeof updateItemRequestSchema>;
type AddSizeInput = z.infer<typeof addItemSizeRequestSchema>;
type UpdateSizeInput = z.infer<typeof updateItemSizeRequestSchema>;
type CreateOptionGroupInput = z.infer<typeof createOptionGroupRequestSchema>;
type UpdateOptionGroupInput = z.infer<typeof updateOptionGroupRequestSchema>;
type CreateOptionInput = z.infer<typeof createOptionRequestSchema>;
type UpdateOptionInput = z.infer<typeof updateOptionRequestSchema>;

function notFound(what: string): ApiError {
  return new ApiError('not_found', `${what} not found`);
}

function invalid(message: string, field: string): ApiError {
  return new ApiError('validation_failed', 'Invalid request', { [field]: [message] });
}

function hasDuplicates(ids: string[]): boolean {
  return new Set(ids).size !== ids.length;
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export function listCategories(brandId: string): Promise<Category[]> {
  return repository.listCategories(brandId);
}

export function createCategory(brandId: string, input: CreateCategoryInput): Promise<Category> {
  return withTransaction((client) => repository.insertCategory(client, brandId, input));
}

export async function updateCategory(
  brandId: string,
  id: string,
  input: UpdateCategoryInput,
): Promise<Category> {
  const current = await repository.findCategory(brandId, id);
  if (!current) throw notFound('Category');
  const next: Category = {
    ...current,
    name: input.name ?? current.name,
    station: input.station ?? current.station,
    active: input.active ?? current.active,
  };
  await withTransaction((client) => repository.saveCategory(client, brandId, next));
  return next;
}

export async function reorderCategories(brandId: string, ids: string[]): Promise<Category[]> {
  if (hasDuplicates(ids)) throw invalid('Category ids must be unique', 'ids');
  await withTransaction(async (client) => {
    const updated = await repository.setCategorySortOrders(client, brandId, ids);
    if (updated !== ids.length) throw notFound('Category');
  });
  return repository.listCategories(brandId);
}

// ---------------------------------------------------------------------------
// Items and sizes
// ---------------------------------------------------------------------------

export function listItems(brandId: string): Promise<MenuItem[]> {
  return repository.listItems(brandId);
}

export async function getItem(brandId: string, id: string): Promise<MenuItem> {
  const item = await repository.findItem(brandId, id);
  if (!item) throw notFound('Item');
  return item;
}

export async function createItem(brandId: string, input: CreateItemInput): Promise<MenuItem> {
  if (input.sizes.filter((size) => size.isDefault).length > 1) {
    throw invalid('Only one size can be the default', 'sizes');
  }

  const hasDefault = input.sizes.some((size) => size.isDefault);
  const id = await withTransaction(async (client) => {
    if (!(await repository.categoryBelongsToBrand(client, brandId, input.categoryId))) {
      throw notFound('Category');
    }
    const itemId = await repository.insertItem(client, brandId, input);
    for (const [index, size] of input.sizes.entries()) {
      await repository.insertSize(client, brandId, {
        itemId,
        name: size.name,
        priceMinor: size.priceMinor,
        isDefault: hasDefault ? size.isDefault === true : index === 0,
        sortOrder: size.sortOrder ?? index,
      });
    }
    return itemId;
  });

  return getItem(brandId, id);
}

export async function updateItem(
  brandId: string,
  id: string,
  input: UpdateItemInput,
): Promise<MenuItem> {
  const current = await repository.findItem(brandId, id);
  if (!current) throw notFound('Item');
  if (input.optionGroupIds && hasDuplicates(input.optionGroupIds)) {
    throw invalid('Option group ids must be unique', 'optionGroupIds');
  }

  const next: MenuItem = {
    ...current,
    name: input.name ?? current.name,
    categoryId: input.categoryId ?? current.categoryId,
    description: input.description !== undefined ? input.description : current.description,
    imageUrl: input.imageUrl !== undefined ? input.imageUrl : current.imageUrl,
    active: input.active ?? current.active,
  };

  await withTransaction(async (client) => {
    if (!(await repository.categoryBelongsToBrand(client, brandId, next.categoryId))) {
      throw notFound('Category');
    }
    if (
      input.optionGroupIds &&
      !(await repository.validateOptionGroupIds(client, brandId, input.optionGroupIds))
    ) {
      throw notFound('Option group');
    }
    await repository.saveItem(client, brandId, next);
    if (input.optionGroupIds) {
      await repository.replaceItemOptionGroups(client, id, input.optionGroupIds);
    }
  });

  return getItem(brandId, id);
}

export async function addSize(brandId: string, itemId: string, input: AddSizeInput) {
  if (!(await repository.findItem(brandId, itemId))) throw notFound('Item');
  const sortOrder = input.sortOrder ?? (await repository.nextSizeSortOrder(itemId));

  return withTransaction(async (client) => {
    const isDefault = input.isDefault ?? false;
    if (isDefault) await repository.clearOtherDefaults(client, itemId, null);
    return repository.insertSize(client, brandId, {
      itemId,
      name: input.name,
      priceMinor: input.priceMinor,
      isDefault,
      sortOrder,
    });
  });
}

export async function updateSize(
  brandId: string,
  id: string,
  input: UpdateSizeInput,
  actorId: string,
) {
  const current = await repository.findSize(brandId, id);
  if (!current) throw notFound('Size');

  const priceMinor = input.priceMinor ?? current.priceMinor;
  const priceChanged = priceMinor !== current.priceMinor;

  // Screen A3: at least one active size and exactly one default, which must be active.
  if (input.isDefault && !(input.active ?? current.active)) {
    throw invalid('Only an active size can be the default', 'isDefault');
  }
  if (input.active === false || input.isDefault === false) {
    const counts = await repository.sizeCounts(current.itemId);
    if (input.active === false && current.active && counts.active <= 1) {
      throw invalid('An item needs at least one active size', 'active');
    }
    if (input.isDefault === false && current.isDefault && counts.defaults <= 1) {
      throw invalid('An item needs exactly one default size', 'isDefault');
    }
    if (input.active === false && current.isDefault && counts.active > 1) {
      throw invalid('Set another size as default before deactivating this one', 'active');
    }
  }

  return withTransaction(async (client) => {
    if (input.isDefault) await repository.clearOtherDefaults(client, current.itemId, current.id);
    const next = {
      ...current,
      name: input.name ?? current.name,
      priceMinor,
      sortOrder: input.sortOrder ?? current.sortOrder,
      isDefault: input.isDefault ?? current.isDefault,
      active: input.active ?? current.active,
    };
    await repository.saveSize(client, brandId, next);

    if (priceChanged) {
      await repository.insertPriceHistory(client, {
        brandId,
        itemSizeId: id,
        oldPriceMinor: current.priceMinor,
        newPriceMinor: priceMinor,
        changedBy: actorId,
      });
      await writeAudit(client, {
        brandId,
        actorType: 'staff',
        actorId,
        action: 'menu.price_changed',
        entityType: 'item_size',
        entityId: id,
        meta: {
          itemId: current.itemId,
          oldPriceMinor: current.priceMinor,
          newPriceMinor: priceMinor,
        },
      });
    }

    return next;
  });
}

// ---------------------------------------------------------------------------
// Option groups and options
// ---------------------------------------------------------------------------

export function listOptionGroups(brandId: string): Promise<OptionGroup[]> {
  return repository.listOptionGroups(brandId);
}

export async function getOptionGroup(brandId: string, id: string): Promise<OptionGroup> {
  const group = await repository.findOptionGroup(brandId, id);
  if (!group) throw notFound('Option group');
  return group;
}

export async function createOptionGroup(
  brandId: string,
  input: CreateOptionGroupInput,
): Promise<OptionGroup> {
  const minSelect = input.minSelect ?? 0;
  const maxSelect = input.maxSelect ?? 1;
  if (minSelect > maxSelect) throw invalid('minSelect cannot exceed maxSelect', 'minSelect');

  const group = await withTransaction((client) =>
    repository.insertOptionGroup(client, brandId, {
      name: input.name,
      minSelect,
      maxSelect,
      sortOrder: input.sortOrder ?? null,
    }),
  );
  return group;
}

export async function updateOptionGroup(
  brandId: string,
  id: string,
  input: UpdateOptionGroupInput,
): Promise<OptionGroup> {
  const current = await repository.findOptionGroup(brandId, id);
  if (!current) throw notFound('Option group');
  const next: OptionGroup = {
    ...current,
    name: input.name ?? current.name,
    minSelect: input.minSelect ?? current.minSelect,
    maxSelect: input.maxSelect ?? current.maxSelect,
    sortOrder: input.sortOrder ?? current.sortOrder,
    active: input.active ?? current.active,
  };
  if (next.minSelect > next.maxSelect) {
    throw invalid('minSelect cannot exceed maxSelect', 'minSelect');
  }
  await withTransaction((client) => repository.saveOptionGroup(client, brandId, next));
  return next;
}

export async function addOption(groupId: string, brandId: string, input: CreateOptionInput) {
  if (!(await repository.findOptionGroup(brandId, groupId))) throw notFound('Option group');
  return withTransaction((client) =>
    repository.insertOption(client, brandId, {
      groupId,
      name: input.name,
      priceDeltaMinor: input.priceDeltaMinor,
      sortOrder: input.sortOrder ?? null,
    }),
  );
}

export async function updateOption(brandId: string, id: string, input: UpdateOptionInput) {
  const current = await repository.findOption(brandId, id);
  if (!current) throw notFound('Option');
  const next = {
    ...current,
    name: input.name ?? current.name,
    priceDeltaMinor: input.priceDeltaMinor ?? current.priceDeltaMinor,
    sortOrder: input.sortOrder ?? current.sortOrder,
    active: input.active ?? current.active,
  };
  await withTransaction((client) => repository.saveOption(client, brandId, next));
  return next;
}

// ---------------------------------------------------------------------------
// Availability
// ---------------------------------------------------------------------------

export async function setItemAvailability(input: {
  brandId: string;
  branchId: string;
  itemId: string;
  available: boolean;
  userId: string;
}): Promise<void> {
  const updated = await withTransaction((client) => repository.setItemAvailability(client, input));
  if (!updated) throw notFound('Item');
  // 7.6: an availability change reaches staff and every live customer menu.
  const data = { itemId: input.itemId };
  notifyBranch(input.branchId, 'availability.changed', data);
  await notifyBranchDevices(input.brandId, input.branchId, 'availability.changed', data);
}

export async function setOptionAvailability(input: {
  brandId: string;
  branchId: string;
  optionId: string;
  available: boolean;
  userId: string;
}): Promise<void> {
  const updated = await withTransaction((client) =>
    repository.setOptionAvailability(client, input),
  );
  if (!updated) throw notFound('Option');
  const data = { optionId: input.optionId };
  notifyBranch(input.branchId, 'availability.changed', data);
  await notifyBranchDevices(input.brandId, input.branchId, 'availability.changed', data);
}

export function listAvailability(brandId: string, branchId: string, search: string) {
  return repository.listAvailability(brandId, branchId, search);
}
