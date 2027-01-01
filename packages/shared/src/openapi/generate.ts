import './extend-zod.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { STATIONS } from '../constants.js';
import {
  addItemSizeRequestSchema,
  authSessionResponseSchema,
  availabilityRequestSchema,
  availabilityResponseSchema,
  availabilityUpdateResponseSchema,
  blockDeviceRequestSchema,
  branchSettingsResponseSchema,
  branchSettingsSchema,
  categoriesResponseSchema,
  categoryResponseSchema,
  categorySchema,
  changePasswordRequestSchema,
  closeTableRequestSchema,
  closeTableResponseSchema,
  createCategoryRequestSchema,
  createItemRequestSchema,
  createOptionGroupRequestSchema,
  createOptionRequestSchema,
  createTableRequestSchema,
  createUserRequestSchema,
  createUserResponseSchema,
  createDeviceSessionRequestSchema,
  customerBillResponseSchema,
  customerBrandSchema,
  customerMenuResponseSchema,
  deviceSessionResponseSchema,
  errorResponseSchema,
  floorResponseSchema,
  floorSchema,
  healthResponseSchema,
  itemResponseSchema,
  itemsResponseSchema,
  itemSizeResponseSchema,
  itemSizeSchema,
  loginRequestSchema,
  menuItemSchema,
  menuOptionResponseSchema,
  menuOptionSchema,
  okResponseSchema,
  openingHoursDaySchema,
  openingHoursSchema,
  orderHistoryResponseSchema,
  orderResponseSchema,
  orderSchema,
  ordersResponseSchema,
  orderingStateSchema,
  optionGroupResponseSchema,
  optionGroupsResponseSchema,
  optionGroupSchema,
  orderingRequestSchema,
  placeOrderRequestSchema,
  recentlyClosedSessionsResponseSchema,
  rejectOrderRequestSchema,
  reorderCategoriesRequestSchema,
  reopenTableResponseSchema,
  staffBillResponseSchema,
  staffOrderDetailResponseSchema,
  staffOrderRequestSchema,
  staffUserResponseSchema,
  staffUsersResponseSchema,
  staffUserSchema,
  stationTicketResponseSchema,
  stationTicketsResponseSchema,
  stationTicketSchema,
  tableResponseSchema,
  tablesResponseSchema,
  tableSchema,
  taxRuleSchema,
  temporaryPasswordResponseSchema,
  ticketStatusRequestSchema,
  todayReportResponseSchema,
  updateBranchSettingsRequestSchema,
  updateCategoryRequestSchema,
  updateItemRequestSchema,
  updateItemSizeRequestSchema,
  updateOptionGroupRequestSchema,
  updateOptionRequestSchema,
  updateTableRequestSchema,
  updateUserRequestSchema,
  voidLineRequestSchema,
} from './schemas.js';

/** Committed contract, consumed by the web app and checked in CI. */
const CONTRACT_DIR = join(import.meta.dirname, '../../openapi');
const CONTRACT_PATH = join(CONTRACT_DIR, 'openapi.json');

const sessionExample = {
  data: {
    user: {
      id: '7f1c9e2a-4b3d-4c5e-8f6a-1b2c3d4e5f60',
      email: 'owner@pulse.pk',
      name: 'Pulse Owner',
      role: 'owner',
      mustChangePassword: false,
    },
    brand: { id: '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d', name: 'Pulse Coffee', theme: 'forest' },
    branches: [{ id: '5e4f3a2b-1c0d-4e8f-9a7b-6c5d4e3f2a1b', name: 'Pulse Gulberg' }],
  },
};

export function buildOpenApiDocument() {
  const registry = new OpenAPIRegistry();
  const health = registry.register('HealthResponse', healthResponseSchema);
  const error = registry.register('ErrorResponse', errorResponseSchema);
  const loginRequest = registry.register('LoginRequest', loginRequestSchema);
  const changePasswordRequest = registry.register('ChangePasswordRequest', changePasswordRequestSchema);
  const sessionResponse = registry.register('AuthSessionResponse', authSessionResponseSchema);
  const okResponse = registry.register('OkResponse', okResponseSchema);

  const category = registry.register('Category', categorySchema);
  const itemSize = registry.register('ItemSize', itemSizeSchema);
  const menuOption = registry.register('MenuOption', menuOptionSchema);
  const optionGroup = registry.register('OptionGroup', optionGroupSchema);
  const menuItem = registry.register('MenuItem', menuItemSchema);
  const categoriesResponse = registry.register('CategoriesResponse', categoriesResponseSchema);
  const categoryResponse = registry.register('CategoryResponse', categoryResponseSchema);
  const itemsResponse = registry.register('ItemsResponse', itemsResponseSchema);
  const itemResponse = registry.register('ItemResponse', itemResponseSchema);
  const itemSizeResponse = registry.register('ItemSizeResponse', itemSizeResponseSchema);
  const optionGroupsResponse = registry.register('OptionGroupsResponse', optionGroupsResponseSchema);
  const optionGroupResponse = registry.register('OptionGroupResponse', optionGroupResponseSchema);
  const menuOptionResponse = registry.register('MenuOptionResponse', menuOptionResponseSchema);
  const createCategoryRequest = registry.register(
    'CreateCategoryRequest',
    createCategoryRequestSchema,
  );
  const updateCategoryRequest = registry.register(
    'UpdateCategoryRequest',
    updateCategoryRequestSchema,
  );
  const reorderCategoriesRequest = registry.register(
    'ReorderCategoriesRequest',
    reorderCategoriesRequestSchema,
  );
  const createItemRequest = registry.register('CreateItemRequest', createItemRequestSchema);
  const updateItemRequest = registry.register('UpdateItemRequest', updateItemRequestSchema);
  const addItemSizeRequest = registry.register('AddItemSizeRequest', addItemSizeRequestSchema);
  const updateItemSizeRequest = registry.register(
    'UpdateItemSizeRequest',
    updateItemSizeRequestSchema,
  );
  const createOptionGroupRequest = registry.register(
    'CreateOptionGroupRequest',
    createOptionGroupRequestSchema,
  );
  const updateOptionGroupRequest = registry.register(
    'UpdateOptionGroupRequest',
    updateOptionGroupRequestSchema,
  );
  const createOptionRequest = registry.register('CreateOptionRequest', createOptionRequestSchema);
  const updateOptionRequest = registry.register('UpdateOptionRequest', updateOptionRequestSchema);
  const availabilityRequest = registry.register('AvailabilityRequest', availabilityRequestSchema);
  const availabilityResponse = registry.register('AvailabilityResponse', availabilityResponseSchema);
  const availabilityUpdateResponse = registry.register(
    'AvailabilityUpdateResponse',
    availabilityUpdateResponseSchema,
  );

  const table = registry.register('Table', tableSchema);
  const tablesResponse = registry.register('TablesResponse', tablesResponseSchema);
  const orderingState = registry.register('OrderingState', orderingStateSchema);
  const customerBrand = registry.register('CustomerBrand', customerBrandSchema);
  const createDeviceSessionRequest = registry.register(
    'CreateDeviceSessionRequest',
    createDeviceSessionRequestSchema,
  );
  const deviceSessionResponse = registry.register(
    'DeviceSessionResponse',
    deviceSessionResponseSchema,
  );
  const customerMenuResponse = registry.register('CustomerMenuResponse', customerMenuResponseSchema);
  const placeOrderRequest = registry.register('PlaceOrderRequest', placeOrderRequestSchema);
  const rejectOrderRequest = registry.register('RejectOrderRequest', rejectOrderRequestSchema);
  const orderingRequest = registry.register('OrderingRequest', orderingRequestSchema);
  const staffOrderRequest = registry.register('StaffOrderRequest', staffOrderRequestSchema);
  const floor = registry.register('Floor', floorSchema);
  const floorResponse = registry.register('FloorResponse', floorResponseSchema);
  const blockDeviceRequest = registry.register('BlockDeviceRequest', blockDeviceRequestSchema);
  const stationTicket = registry.register('StationTicket', stationTicketSchema);
  const stationTicketsResponse = registry.register(
    'StationTicketsResponse',
    stationTicketsResponseSchema,
  );
  const stationTicketResponse = registry.register(
    'StationTicketResponse',
    stationTicketResponseSchema,
  );
  const ticketStatusRequest = registry.register('TicketStatusRequest', ticketStatusRequestSchema);
  const order = registry.register('Order', orderSchema);
  const orderResponse = registry.register('OrderResponse', orderResponseSchema);
  const ordersResponse = registry.register('OrdersResponse', ordersResponseSchema);
  const voidLineRequest = registry.register('VoidLineRequest', voidLineRequestSchema);
  const closeTableRequest = registry.register('CloseTableRequest', closeTableRequestSchema);
  const closeTableResponse = registry.register('CloseTableResponse', closeTableResponseSchema);
  const reopenTableResponse = registry.register('ReopenTableResponse', reopenTableResponseSchema);
  const customerBillResponse = registry.register('CustomerBillResponse', customerBillResponseSchema);
  const staffBillResponse = registry.register('StaffBillResponse', staffBillResponseSchema);
  const recentlyClosedSessionsResponse = registry.register(
    'RecentlyClosedSessionsResponse',
    recentlyClosedSessionsResponseSchema,
  );
  const orderHistoryResponse = registry.register('OrderHistoryResponse', orderHistoryResponseSchema);
  const staffOrderDetailResponse = registry.register(
    'StaffOrderDetailResponse',
    staffOrderDetailResponseSchema,
  );
  const todayReportResponse = registry.register('TodayReportResponse', todayReportResponseSchema);
  const tableResponse = registry.register('TableResponse', tableResponseSchema);
  const createTableRequest = registry.register('CreateTableRequest', createTableRequestSchema);
  const updateTableRequest = registry.register('UpdateTableRequest', updateTableRequestSchema);

  const staffUser = registry.register('StaffUser', staffUserSchema);
  const staffUsersResponse = registry.register('StaffUsersResponse', staffUsersResponseSchema);
  const staffUserResponse = registry.register('StaffUserResponse', staffUserResponseSchema);
  const createUserRequest = registry.register('CreateUserRequest', createUserRequestSchema);
  const createUserResponse = registry.register('CreateUserResponse', createUserResponseSchema);
  const updateUserRequest = registry.register('UpdateUserRequest', updateUserRequestSchema);
  const temporaryPasswordResponse = registry.register(
    'TemporaryPasswordResponse',
    temporaryPasswordResponseSchema,
  );

  const taxRule = registry.register('TaxRule', taxRuleSchema);
  const openingHoursDay = registry.register('OpeningHoursDay', openingHoursDaySchema);
  const openingHours = registry.register('OpeningHours', openingHoursSchema);
  const branchSettings = registry.register('BranchSettings', branchSettingsSchema);
  const branchSettingsResponse = registry.register(
    'BranchSettingsResponse',
    branchSettingsResponseSchema,
  );
  const updateBranchSettingsRequest = registry.register(
    'UpdateBranchSettingsRequest',
    updateBranchSettingsRequestSchema,
  );

  const categoryExample = {
    id: '0b6f7a8c-1d2e-4f30-9a4b-5c6d7e8f9a0b',
    name: 'Hot Drinks',
    station: 'bar',
    sortOrder: 0,
    active: true,
  };
  const sizeExample = {
    id: '1c7f8a9d-2e3f-4a41-8b5c-6d7e8f9a0b1c',
    itemId: '2d8f9a0e-3f4a-4b52-9c6d-7e8f9a0b1c2d',
    name: 'Regular',
    priceMinor: 52000,
    sortOrder: 0,
    isDefault: true,
    active: true,
  };
  const optionExample = {
    id: '3e9f0a1f-4a5b-4c63-8d7e-8f9a0b1c2d3e',
    groupId: '4f0a1b2c-5b6c-4d74-9e8f-9a0b1c2d3e4f',
    name: 'Oat Milk',
    priceDeltaMinor: 50000,
    sortOrder: 4,
    active: true,
  };
  const optionGroupExample = {
    id: '4f0a1b2c-5b6c-4d74-9e8f-9a0b1c2d3e4f',
    name: 'Milk',
    minSelect: 0,
    maxSelect: 1,
    sortOrder: 0,
    active: true,
    options: [optionExample],
  };
  const itemExample = {
    id: '2d8f9a0e-3f4a-4b52-9c6d-7e8f9a0b1c2d',
    categoryId: categoryExample.id,
    name: 'Cappuccino',
    description: null,
    imageUrl: null,
    sortOrder: 5,
    active: true,
    sizes: [sizeExample],
    optionGroups: [optionGroupExample],
  };

  const json = <T extends z.ZodType>(schema: T, example: unknown) => ({
    content: { 'application/json': { schema, example } },
  });

  registry.registerComponent('securitySchemes', 'staffSession', {
    type: 'apiKey',
    in: 'cookie',
    name: 'ss',
    description: 'Staff session cookie, set by POST /api/s/auth/login.',
  });

  registry.registerComponent('securitySchemes', 'deviceSession', {
    type: 'apiKey',
    in: 'cookie',
    name: 'ds',
    description: 'Customer device session cookie, set by POST /api/c/session.',
  });

  const errorResponse = (
    description: string,
    code: z.infer<typeof errorResponseSchema>['error']['code'],
    message: string,
  ) => ({
    description,
    content: {
      'application/json': { schema: error, example: { error: { code, message } } },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/healthz',
    tags: ['system'],
    summary: 'Health check',
    description: 'Returns ok when the API can reach PostgreSQL.',
    responses: {
      200: {
        description: 'API and database are reachable.',
        content: {
          'application/json': {
            schema: health,
            example: { data: { status: 'ok' } },
          },
        },
      },
      503: {
        description: 'Database unavailable.',
        content: {
          'application/json': {
            schema: error,
            example: { error: { code: 'internal_error', message: 'Database unavailable' } },
          },
        },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/auth/login',
    tags: ['staff auth'],
    summary: 'Staff login',
    description:
      'Checks email and password, then sets the httpOnly ss session cookie. Five failed ' +
      'attempts lock the account for 15 minutes; 20 attempts per 15 minutes per IP are allowed.',
    request: {
      body: { content: { 'application/json': { schema: loginRequest } } },
    },
    responses: {
      200: {
        description: 'Signed in.',
        content: { 'application/json': { schema: sessionResponse, example: sessionExample } },
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      401: errorResponse('Wrong email or password, or the account is locked.', 'unauthorized', 'Invalid email or password'),
      403: errorResponse('Missing CSRF header or a foreign origin.', 'forbidden', 'Request rejected'),
      429: errorResponse('Too many login attempts from this IP.', 'rate_limited', 'Too many login attempts, try again later'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/auth/logout',
    tags: ['staff auth'],
    summary: 'Staff logout',
    description: 'Revokes the current session and clears the ss cookie.',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Signed out.',
        content: { 'application/json': { schema: okResponse, example: { data: { ok: true } } } },
      },
      401: errorResponse('No valid staff session.', 'unauthorized', 'Sign in required'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/s/auth/me',
    tags: ['staff auth'],
    summary: 'Current staff session',
    description: 'Returns the user, role, brand and the branches this user can work in.',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Current staff session.',
        content: { 'application/json': { schema: sessionResponse, example: sessionExample } },
      },
      401: errorResponse('No valid staff session.', 'unauthorized', 'Sign in required'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/auth/change-password',
    tags: ['staff auth'],
    summary: 'Change own password',
    description:
      'Requires the current password and a new password of at least 10 characters. Clears ' +
      'must_change_password and revokes every other session of the user.',
    security: [{ staffSession: [] }],
    request: {
      body: { content: { 'application/json': { schema: changePasswordRequest } } },
    },
    responses: {
      200: {
        description: 'Password changed.',
        content: { 'application/json': { schema: okResponse, example: { data: { ok: true } } } },
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      401: errorResponse('No valid session, or the current password is wrong.', 'unauthorized', 'Sign in required'),
    },
  });

  const staffErrors = {
    401: errorResponse('No valid staff session.', 'unauthorized', 'Sign in required'),
    403: errorResponse(
      'Role not allowed, or the password must be changed first.',
      'forbidden',
      'You do not have access to this action',
    ),
  };

  registry.registerPath({
    method: 'get',
    path: '/api/a/categories',
    tags: ['admin menu'],
    summary: 'List categories',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Categories in display order.',
        ...json(categoriesResponse, { data: [categoryExample] }),
      },
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/a/categories',
    tags: ['admin menu'],
    summary: 'Create a category',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: createCategoryRequest } } } },
    responses: {
      201: {
        description: 'Category created.',
        ...json(categoryResponse, { data: categoryExample }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/a/categories/{id}',
    tags: ['admin menu'],
    summary: 'Update a category',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: updateCategoryRequest } } } },
    responses: {
      200: {
        description: 'Category updated.',
        ...json(categoryResponse, { data: categoryExample }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such category in this brand.', 'not_found', 'Category not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/a/categories/reorder',
    tags: ['admin menu'],
    summary: 'Reorder categories',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: reorderCategoriesRequest } } } },
    responses: {
      200: {
        description: 'Categories in their new order.',
        ...json(categoriesResponse, { data: [categoryExample] }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('An id is not a category of this brand.', 'not_found', 'Category not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/a/items',
    tags: ['admin menu'],
    summary: 'List items with sizes and option groups',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Every item of the brand.',
        ...json(itemsResponse, { data: [itemExample] }),
      },
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/a/items',
    tags: ['admin menu'],
    summary: 'Create an item with at least one size',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: createItemRequest } } } },
    responses: {
      201: { description: 'Item created.', ...json(itemResponse, { data: itemExample }) },
      400: errorResponse(
        'Body failed validation, or more than one size is marked default.',
        'validation_failed',
        'Invalid request',
      ),
      404: errorResponse('No such category in this brand.', 'not_found', 'Category not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/a/items/{id}',
    tags: ['admin menu'],
    summary: 'Read one item',
    security: [{ staffSession: [] }],
    responses: {
      200: { description: 'The item.', ...json(itemResponse, { data: itemExample }) },
      404: errorResponse('No such item in this brand.', 'not_found', 'Item not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/a/items/{id}',
    tags: ['admin menu'],
    summary: 'Update an item and its attached option groups',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: updateItemRequest } } } },
    responses: {
      200: { description: 'Item updated.', ...json(itemResponse, { data: itemExample }) },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse(
        'No such item, category or option group in this brand.',
        'not_found',
        'Item not found',
      ),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/a/items/{id}/sizes',
    tags: ['admin menu'],
    summary: 'Add a size to an item',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: addItemSizeRequest } } } },
    responses: {
      201: { description: 'Size created.', ...json(itemSizeResponse, { data: sizeExample }) },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such item in this brand.', 'not_found', 'Item not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/a/sizes/{id}',
    tags: ['admin menu'],
    summary: 'Update a size',
    description:
      'A price change writes a price_history row and a menu.price_changed audit row in the ' +
      'same transaction.',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: updateItemSizeRequest } } } },
    responses: {
      200: { description: 'Size updated.', ...json(itemSizeResponse, { data: sizeExample }) },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such size in this brand.', 'not_found', 'Size not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/a/option-groups',
    tags: ['admin menu'],
    summary: 'List option groups with their options',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Option groups in display order.',
        ...json(optionGroupsResponse, { data: [optionGroupExample] }),
      },
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/a/option-groups',
    tags: ['admin menu'],
    summary: 'Create an option group',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: createOptionGroupRequest } } } },
    responses: {
      201: {
        description: 'Option group created.',
        ...json(optionGroupResponse, { data: optionGroupExample }),
      },
      400: errorResponse(
        'Body failed validation, or minSelect exceeds maxSelect.',
        'validation_failed',
        'Invalid request',
      ),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/a/option-groups/{id}',
    tags: ['admin menu'],
    summary: 'Update an option group',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: updateOptionGroupRequest } } } },
    responses: {
      200: {
        description: 'Option group updated.',
        ...json(optionGroupResponse, { data: optionGroupExample }),
      },
      400: errorResponse(
        'Body failed validation, or minSelect exceeds maxSelect.',
        'validation_failed',
        'Invalid request',
      ),
      404: errorResponse('No such option group in this brand.', 'not_found', 'Option group not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/a/option-groups/{id}/options',
    tags: ['admin menu'],
    summary: 'Add an option to a group',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: createOptionRequest } } } },
    responses: {
      201: {
        description: 'Option created.',
        ...json(menuOptionResponse, { data: optionExample }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such option group in this brand.', 'not_found', 'Option group not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/a/options/{id}',
    tags: ['admin menu'],
    summary: 'Update an option',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: updateOptionRequest } } } },
    responses: {
      200: { description: 'Option updated.', ...json(menuOptionResponse, { data: optionExample }) },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such option in this brand.', 'not_found', 'Option not found'),
      ...staffErrors,
    },
  });

  // Availability is per branch; R1 has one branch per brand.
  registry.registerPath({
    method: 'post',
    path: '/api/s/items/{id}/availability',
    tags: ['availability'],
    summary: 'Mark an item sold out or available',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: availabilityRequest } } } },
    responses: {
      200: {
        description: 'Availability stored for the staff member’s branch.',
        ...json(availabilityUpdateResponse, {
          data: { id: itemExample.id, available: false },
        }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such item in this brand.', 'not_found', 'Item not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/options/{id}/availability',
    tags: ['availability'],
    summary: 'Mark an option sold out or available',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: availabilityRequest } } } },
    responses: {
      200: {
        description: 'Availability stored for the staff member’s branch.',
        ...json(availabilityUpdateResponse, {
          data: { id: optionExample.id, available: false },
        }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such option in this brand.', 'not_found', 'Option not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/s/availability',
    tags: ['availability'],
    summary: 'List item and option availability',
    description: 'Supports a q search on the name. No stored row means available.',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Items and options with their current availability.',
        ...json(availabilityResponse, {
          data: {
            items: [
              {
                id: itemExample.id,
                name: itemExample.name,
                categoryName: categoryExample.name,
                active: true,
                available: false,
              },
            ],
            options: [
              {
                id: optionExample.id,
                name: optionExample.name,
                groupName: optionGroupExample.name,
                active: true,
                available: true,
              },
            ],
          },
        }),
      },
      400: errorResponse('Query failed validation.', 'validation_failed', 'Invalid request'),
      ...staffErrors,
    },
  });

  // -------------------------------------------------------------------------
  // Customer entry and menu (section 8.1, screens C1–C3, 16.3)
  // -------------------------------------------------------------------------

  const deviceSessionExample = {
    brand: {
      name: 'Pulse Coffee',
      logoUrl: null,
      primaryColor: '#1f2937',
      showPoweredBy: true,
    },
    branchName: 'Pulse Gulberg',
    tableLabel: 'T4',
    currency: 'PKR',
    ordering: { open: true, reason: 'none', message: '' },
  };
  const customerMenuExample = {
    currency: 'PKR',
    ordering: { open: true, reason: 'none', message: '' },
    theme: 'forest',
    categories: [
      {
        id: categoryExample.id,
        name: 'Hot Drinks',
        items: [
          {
            id: itemExample.id,
            name: 'Cappuccino',
            description: null,
            imageUrl: null,
            available: true,
            sizes: [
              {
                id: sizeExample.id,
                name: 'Regular',
                priceMinor: 68000,
                isDefault: true,
              },
            ],
            optionGroups: [
              {
                id: optionGroupExample.id,
                name: 'Milk',
                minSelect: 0,
                maxSelect: 1,
                options: [
                  {
                    id: optionExample.id,
                    name: 'Oat Milk',
                    priceDeltaMinor: 50000,
                    available: true,
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };

  registry.registerPath({
    method: 'post',
    path: '/api/c/session',
    tags: ['customer session'],
    summary: 'Start or refresh a device session',
    description:
      'Finds the table by qr token, refuses blocked devices, reuses a live session for the same ' +
      'table, otherwise creates one. Sets the httpOnly ds cookie with path /api/c. Returns the ' +
      'brand theme, table label and whether ordering is open (16.3).',
    request: {
      body: { content: { 'application/json': { schema: createDeviceSessionRequest } } },
    },
    responses: {
      200: {
        description: 'Device session ready.',
        ...json(deviceSessionResponse, { data: deviceSessionExample }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      403: errorResponse('This device is blocked in the branch.', 'device_blocked', 'Ordering is not available on this device'),
      404: errorResponse('Unknown or inactive QR token.', 'table_not_found', 'This table code is not active'),
      429: errorResponse('Too many new sessions from this IP.', 'rate_limited', 'Please wait a moment and try again'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/c/menu',
    tags: ['customer menu'],
    summary: 'Full branch menu for the device session',
    description:
      'Active categories, items, sizes and option groups with branch availability. Sold-out rows ' +
      'stay in the payload with available false (7.6). The ETag changes when the menu or the ' +
      'ordering state changes; send If-None-Match to get 304.',
    security: [{ deviceSession: [] }],
    responses: {
      200: {
        description: 'Menu for the branch of this device session.',
        headers: {
          ETag: { description: 'Entity tag for If-None-Match.', schema: { type: 'string' } },
        },
        ...json(customerMenuResponse, { data: customerMenuExample }),
      },
      304: { description: 'The menu has not changed; reuse the cached body.' },
      401: errorResponse('No, expired or revoked device session.', 'session_expired', 'This table session ended, please scan the QR code on your table again'),
    },
  });

  // -------------------------------------------------------------------------
  // Customer orders (section 8.1, 7.2, 7.3 and 16.7)
  // -------------------------------------------------------------------------

  const orderExample = {
    id: '9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d',
    shortCode: '#42',
    status: 'pending',
    paymentPref: 'table',
    subtotalMinor: 52000,
    discountMinor: 0,
    taxMinor: 0,
    totalMinor: 52000,
    note: null,
    createdAt: '2026-12-03T07:12:00.000Z',
    expiresAt: '2026-12-03T07:22:00.000Z',
    rejectReason: null,
    items: [
      {
        id: '8a7b6c5d-4e3f-4a2b-9c1d-0e9f8a7b6c5d',
        itemId: itemExample.id,
        sizeId: sizeExample.id,
        optionIds: [],
        itemName: 'Cappuccino',
        sizeName: 'Regular',
        quantity: 1,
        unitPriceMinor: 52000,
        lineTotalMinor: 52000,
        voided: false,
        note: null,
        options: [],
      },
    ],
    tickets: [],
  };

  registry.registerPath({
    method: 'post',
    path: '/api/c/orders',
    tags: ['customer orders'],
    summary: 'Place an order',
    description:
      'Runs the section 7.2 pipeline: device and table checks, blocked device, idempotency, body ' +
      'validation, pending limit, server-side pricing and availability, then one transaction for ' +
      'the order, its lines and its short code. Reusing an Idempotency-Key returns the original ' +
      'order with 200. Prices exclude tax; tax is added at payment (16.12).',
    security: [{ deviceSession: [] }],
    request: {
      headers: z.object({ 'idempotency-key': z.string().min(1).max(200) }),
      body: { content: { 'application/json': { schema: placeOrderRequest } } },
    },
    responses: {
      201: { description: 'Order placed and waiting for staff.', ...json(orderResponse, { data: orderExample }) },
      200: {
        description: 'The Idempotency-Key was already used; the original order is returned.',
        ...json(orderResponse, { data: orderExample }),
      },
      400: errorResponse('Body failed validation, or Idempotency-Key is missing.', 'validation_failed', 'Invalid request'),
      401: errorResponse('No, expired or revoked device session.', 'session_expired', 'This table session ended, please scan the QR code on your table again'),
      403: errorResponse('This device is blocked in the branch.', 'device_blocked', 'Ordering is not available on this device'),
      409: errorResponse(
        'Ordering is paused or outside opening hours, or an item or option is sold out.',
        'ordering_closed',
        'Ordering is paused right now, please ask staff.',
      ),
      422: errorResponse(
        'An item, size or option is invalid, an option rule failed, or the total exceeds the cap.',
        'item_invalid',
        'An item is no longer on the menu',
      ),
      429: errorResponse(
        'A pending order exists for this device, or a rate limit was hit.',
        'pending_limit',
        'You already have an order waiting for confirmation',
      ),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/c/orders',
    tags: ['customer orders'],
    summary: 'This device’s orders from the last 24 hours',
    security: [{ deviceSession: [] }],
    responses: {
      200: {
        description: 'Orders newest first.',
        ...json(ordersResponse, { data: [orderExample] }),
      },
      401: errorResponse('No, expired or revoked device session.', 'session_expired', 'This table session ended, please scan the QR code on your table again'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/c/orders/{id}',
    tags: ['customer orders'],
    summary: 'One order of this device with lines and ticket statuses',
    security: [{ deviceSession: [] }],
    responses: {
      200: { description: 'The order.', ...json(orderResponse, { data: orderExample }) },
      401: errorResponse('No, expired or revoked device session.', 'session_expired', 'This table session ended, please scan the QR code on your table again'),
      404: errorResponse('No such order for this device.', 'not_found', 'Order not found'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/c/orders/{id}/cancel',
    tags: ['customer orders'],
    summary: 'Cancel a pending order',
    security: [{ deviceSession: [] }],
    responses: {
      200: {
        description: 'Order cancelled.',
        ...json(orderResponse, { data: { ...orderExample, status: 'cancelled' } }),
      },
      401: errorResponse('No, expired or revoked device session.', 'session_expired', 'This table session ended, please scan the QR code on your table again'),
      404: errorResponse('No such order for this device.', 'not_found', 'Order not found'),
      409: errorResponse('The order is no longer pending.', 'invalid_transition', 'This order can no longer be cancelled'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/c/bill',
    tags: ['customer orders'],
    summary: 'Running bill of the table’s open session',
    description:
      'Section 7.5: only a device with at least one accepted or completed order in the open ' +
      'session may read it. Prices exclude tax; the bill shows the subtotal and the tax note (16.12).',
    security: [{ deviceSession: [] }],
    responses: {
      200: {
        description: 'Accepted and completed orders of the session with the running subtotal.',
        ...json(customerBillResponse, {
          data: {
            sessionId: '2b3c4d5e-6f70-4a8b-9c0d-1e2f3a4b5c6d',
            currency: 'PKR',
            orders: [{ ...orderExample, status: 'accepted' }],
            totalMinor: 52000,
            taxRules: [
              { paymentMethod: 'cash', rateBps: 1600 },
              { paymentMethod: 'card', rateBps: 800 },
              { paymentMethod: 'wallet', rateBps: 800 },
              { paymentMethod: 'other', rateBps: 1600 },
            ],
          },
        }),
      },
      401: errorResponse('No, expired or revoked device session.', 'session_expired', 'This table session ended, please scan the QR code on your table again'),
      403: errorResponse(
        'This device has no accepted order in the table’s open session.',
        'bill_not_available',
        'The bill is only available after staff accept an order',
      ),
    },
  });

  // -------------------------------------------------------------------------
  // Staff floor, approval and realtime (7.3, 7.4, 9, 16.3 and 16.5)
  // -------------------------------------------------------------------------

  const floorPendingExample = {
    ...orderExample,
    tableId: '4d5e6f70-8a9b-4c1d-9e2f-3a4b5c6d7e8f',
    tableLabel: 'T4',
    deviceSessionId: '6d7e8f9a-0b1c-4d2e-8f3a-4b5c6d7e8f90',
    deviceLabel: 'Phone',
    clientDeviceId: 'phone-abc12345',
    deviceFirstSeenAt: '2026-12-03T07:15:00.000Z',
    newDevice: true,
    minutesWaiting: 2,
  };
  const floorExample = {
    orderingEnabled: true,
    currency: 'PKR',
    pending: [floorPendingExample],
    tables: [
      {
        id: '4d5e6f70-8a9b-4c1d-9e2f-3a4b5c6d7e8f',
        label: 'T1',
        state: 'occupied',
        runningTotalMinor: 52000,
        minutesOpen: 18,
        readyCount: 0,
        stale: false,
      },
    ],
    readyTickets: [
      {
        id: '7e8f9a0b-1c2d-4e3f-8a4b-5c6d7e8f9a0b',
        orderId: orderExample.id,
        shortCode: orderExample.shortCode,
        tableId: '4d5e6f70-8a9b-4c1d-9e2f-3a4b5c6d7e8f',
        tableLabel: 'T1',
        station: 'bar',
        status: 'ready',
      },
    ],
  };

  registry.registerPath({
    method: 'get',
    path: '/api/s/floor',
    tags: ['staff floor'],
    summary: 'Floor screen data',
    description:
      'Pending orders oldest first with the new-device flag and minutes waiting, the table grid ' +
      'with running totals, and the tickets that are ready to serve.',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Everything the floor screen shows, from this staff member’s branch.',
        ...json(floor, { data: floorExample }),
      },
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/s/tickets',
    tags: ['staff stations'],
    summary: 'Active tickets for a station',
    description:
      'Section 8.2 and S3: new, preparing and ready tickets with the station’s own lines. Bar and ' +
      'kitchen default to their own station; floor, manager and owner may pass either station.',
    security: [{ staffSession: [] }],
    request: { query: z.object({ station: z.enum(STATIONS).optional() }) },
    responses: {
      200: {
        description: 'Active tickets for the station, oldest order first.',
        ...json(stationTicketsResponse, {
          data: [
            {
              id: '9a0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d',
              orderId: orderExample.id,
              shortCode: orderExample.shortCode,
              tableLabel: 'T1',
              station: 'bar',
              status: 'new',
              createdAt: orderExample.createdAt,
              minutesWaiting: 3,
              items: [
                {
                  id: '0b1c2d3e-4f5a-4b6c-8d7e-8f9a0b1c2d3e',
                  quantity: 1,
                  itemName: 'Cappuccino',
                  sizeName: 'Regular',
                  note: null,
                  options: ['Oat Milk'],
                },
              ],
            },
          ],
        }),
      },
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/tickets/{id}/status',
    tags: ['staff stations'],
    summary: 'Move a ticket forward',
    description:
      'Section 7.4: new to preparing to ready to served, and new straight to ready. No backward ' +
      'steps. Bar and kitchen move their own station, floor marks served, manager and owner may ' +
      'skip forward. Serving the last open ticket completes the order and publishes order.updated.',
    security: [{ staffSession: [] }],
    request: {
      body: { content: { 'application/json': { schema: ticketStatusRequest } } },
    },
    responses: {
      200: {
        description: 'Ticket after the transition.',
        ...json(stationTicketResponse, {
          data: {
            id: '9a0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d',
            orderId: orderExample.id,
            shortCode: orderExample.shortCode,
            tableLabel: 'T1',
            station: 'bar',
            status: 'preparing',
            createdAt: orderExample.createdAt,
            minutesWaiting: 3,
            items: [
              {
                id: '0b1c2d3e-4f5a-4b6c-8d7e-8f9a0b1c2d3e',
                quantity: 1,
                itemName: 'Cappuccino',
                sizeName: 'Regular',
                note: null,
                options: ['Oat Milk'],
              },
            ],
          },
        }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such ticket in this branch.', 'not_found', 'Ticket not found'),
      409: errorResponse(
        'The ticket is not earlier in the chain than the requested state.',
        'invalid_transition',
        'This ticket cannot move to that state',
      ),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/s/orders/{id}',
    tags: ['staff floor'],
    summary: 'One order with lines, tickets, device and approval details',
    security: [{ staffSession: [] }],
    responses: {
      200: { description: 'The order.', ...json(staffOrderDetailResponse, { data: { ...orderExample, tableLabel: 'T1', deviceLabel: 'Phone', acceptedByName: 'Pulse Floor', rejectedByName: null, payments: [] } }) },
      404: errorResponse('No such order in this branch.', 'not_found', 'Order not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/orders/{id}/accept',
    tags: ['staff floor'],
    summary: 'Accept a pending order',
    description:
      'One transaction locks the order and finds or creates the open table session, so parallel ' +
      'accepts share a single session. Creates one ticket per station and publishes ' +
      'order.updated, ticket.updated and table.updated after commit.',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Order accepted with its tickets.',
        ...json(orderResponse, { data: { ...orderExample, status: 'accepted' } }),
      },
      404: errorResponse('No such order in this branch.', 'not_found', 'Order not found'),
      409: errorResponse(
        'The order is no longer pending or has passed expires_at.',
        'order_not_pending',
        'This order is no longer pending',
      ),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/orders/{id}/reject',
    tags: ['staff floor'],
    summary: 'Reject a pending order with a reason',
    security: [{ staffSession: [] }],
    request: {
      body: { content: { 'application/json': { schema: rejectOrderRequest } } },
    },
    responses: {
      200: {
        description: 'Order rejected.',
        ...json(orderResponse, { data: { ...orderExample, status: 'rejected' } }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such order in this branch.', 'not_found', 'Order not found'),
      409: errorResponse(
        'The order is no longer pending or has expired.',
        'order_not_pending',
        'This order is no longer pending',
      ),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/s/menu',
    tags: ['staff floor'],
    summary: 'Menu for staff-entered orders',
    description: 'Same payload as the customer menu, available while ordering is paused (16.5).',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Active menu with branch availability.',
        ...json(customerMenuResponse, { data: customerMenuExample }),
      },
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/orders',
    tags: ['staff floor'],
    summary: 'Take an order at the table',
    description:
      'Section 16.5: prices on the server, creates the order already accepted with a table ' +
      'session and its tickets, and skips the device, cap and ordering checks. Idempotency-Key ' +
      'is required; replaying it returns the original order.',
    security: [{ staffSession: [] }],
    request: {
      headers: z.object({ 'idempotency-key': z.string().min(1).max(200) }),
      body: { content: { 'application/json': { schema: staffOrderRequest } } },
    },
    responses: {
      201: {
        description: 'Order created and accepted.',
        ...json(orderResponse, { data: { ...orderExample, status: 'accepted' } }),
      },
      200: {
        description: 'The Idempotency-Key was already used; the original order is returned.',
        ...json(orderResponse, { data: { ...orderExample, status: 'accepted' } }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such table in this branch.', 'not_found', 'Table not found'),
      422: errorResponse(
        'An item, size or option is invalid or unavailable.',
        'item_invalid',
        'An item is no longer on the menu',
      ),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/ordering',
    tags: ['staff floor'],
    summary: 'Pause or resume customer ordering',
    description: 'Section 16.3: publishes menu.changed to staff and to every live device session.',
    security: [{ staffSession: [] }],
    request: {
      body: { content: { 'application/json': { schema: orderingRequest } } },
    },
    responses: {
      200: {
        description: 'Ordering state saved.',
        ...json(okResponse, { data: { ok: true } }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/devices/block',
    tags: ['staff floor'],
    summary: 'Block a customer device (S6)',
    description:
      'Section 7.7 and S6: writes blocked_devices for this branch and revokes every live session ' +
      'of that client device. A blocked device gets 403 device_blocked on the next session create.',
    security: [{ staffSession: [] }],
    request: {
      body: { content: { 'application/json': { schema: blockDeviceRequest } } },
    },
    responses: {
      200: {
        description: 'Device blocked and its sessions revoked.',
        ...json(okResponse, { data: { ok: true } }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      ...staffErrors,
    },
  });

  // -------------------------------------------------------------------------
  // S4 billing, close variants and reopen (7.5, 16.4, 16.7, 16.12)
  // -------------------------------------------------------------------------

  const staffBillOrderExample = { ...orderExample, status: 'accepted', deviceLabel: 'Phone' };
  const paymentExample = {
    method: 'cash',
    subtotalMinor: 52000,
    taxMinor: 8320,
    amountMinor: 60320,
    createdAt: '2026-12-03T07:20:00.000Z',
  };
  const staffBillExample = {
    sessionId: '2b3c4d5e-6f70-4a8b-9c0d-1e2f3a4b5c6d',
    tableId: '4d5e6f70-8a9b-4c1d-9e2f-3a4b5c6d7e8f',
    tableLabel: 'T1',
    openedAt: '2026-12-03T07:00:00.000Z',
    currency: 'PKR',
    orders: [staffBillOrderExample],
    payments: [paymentExample],
    subtotalMinor: 52000,
    remainingSubtotalMinor: 0,
    pendingOrders: 0,
    payOptions: [
      { method: 'cash', subtotalMinor: 0, taxMinor: 0, totalMinor: 0 },
      { method: 'card', subtotalMinor: 0, taxMinor: 0, totalMinor: 0 },
    ],
    taxRules: [
      { paymentMethod: 'cash', rateBps: 1600 },
      { paymentMethod: 'card', rateBps: 800 },
    ],
  };
  const orderHistoryExample = {
    orders: [
      {
        id: orderExample.id,
        shortCode: orderExample.shortCode,
        status: 'accepted',
        tableLabel: 'T1',
        deviceLabel: 'Phone',
        paymentPref: 'table',
        totalMinor: 52000,
        createdAt: orderExample.createdAt,
        acceptedByName: 'Pulse Floor',
      },
    ],
    nextCursor: null,
  };
  const recentlyClosedExample = {
    id: '2b3c4d5e-6f70-4a8b-9c0d-1e2f3a4b5c6d',
    tableId: '4d5e6f70-8a9b-4c1d-9e2f-3a4b5c6d7e8f',
    tableLabel: 'T1',
    closedAt: '2026-12-03T07:30:00.000Z',
    totalMinor: 60320,
    closeReason: 'paid',
    reopenable: true,
  };
  const todayExample = {
    businessDate: '2026-12-03',
    currency: 'PKR',
    paidMinor: 60320,
    taxCollectedMinor: 8320,
    netPaidMinor: 52000,
    billedMinor: 52000,
    voidedMinor: 0,
    ordersCount: 1,
    averageOrderMinor: 52000,
    unpaidCloses: { count: 0, totalMinor: 0 },
    topItems: [{ name: 'Cappuccino', quantity: 1, revenueMinor: 52000 }],
    byMethod: [{ method: 'cash', amountMinor: 60320, taxMinor: 8320, count: 1 }],
  };

  registry.registerPath({
    method: 'get',
    path: '/api/s/tables/{id}/bill',
    tags: ['staff billing'],
    summary: 'The open session’s bill for S4',
    description:
      'Orders grouped with device labels, recorded payments and payOptions with live tax per method ' +
      '(16.12). remainingSubtotalMinor excludes payments already recorded after a reopen.',
    security: [{ staffSession: [] }],
    responses: {
      200: { description: 'The table’s open session.', ...json(staffBillResponse, { data: staffBillExample }) },
      404: errorResponse('This table has no open session.', 'not_found', 'This table does not have an open session'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/order-items/{id}/void',
    tags: ['staff billing'],
    summary: 'Void one line with a reason',
    description:
      'Section 7.5: allowed on accepted or completed orders while the session is open. Recomputes ' +
      'order totals, cancels a ticket whose lines are all voided, audits and publishes updates.',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: voidLineRequest } } } },
    responses: {
      200: { description: 'The order after the void.', ...json(orderResponse, { data: orderExample }) },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such line in this branch.', 'not_found', 'Order line not found'),
      409: errorResponse(
        'The line is already voided, the order is not accepted, or the session is closed.',
        'invalid_transition',
        'This line cannot be voided',
      ),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/s/table-sessions/recent',
    tags: ['staff billing'],
    summary: 'Tables closed in the last 30 minutes',
    description: 'Section 16.4: manager and owner see this list with a Reopen button.',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Recently closed sessions, newest first.',
        ...json(recentlyClosedSessionsResponse, { data: [recentlyClosedExample] }),
      },
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/table-sessions/{id}/close',
    tags: ['staff billing'],
    summary: 'Close a table, paid or without payment',
    description:
      'Section 7.5 with 16.4 and 16.12: one body is a paid close (method, amountMinor, optional ' +
      'externalReceiptRef) and the other is a no-payment close (reason and note). Rejects pending ' +
      'orders, serves live tickets, completes orders, revokes the table’s devices and publishes ' +
      'table.updated plus session.revoked.',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: closeTableRequest } } } },
    responses: {
      200: {
        description: 'Session closed.',
        ...json(closeTableResponse, {
          data: {
            sessionId: staffBillExample.sessionId,
            totalMinor: 60320,
            closeReason: 'paid',
            closedAt: recentlyClosedExample.closedAt,
          },
        }),
      },
      400: errorResponse('Body failed validation.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such session in this branch.', 'not_found', 'Table session not found'),
      409: errorResponse(
        'The session is closed, a pending order exists, or amountMinor does not match the bill.',
        'amount_mismatch',
        'The total changed, check the bill and try again',
      ),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/s/table-sessions/{id}/reopen',
    tags: ['staff billing'],
    summary: 'Reopen a recently closed table',
    description:
      'Section 16.4: manager and owner only, inside reopen_window_min and only when the table has ' +
      'no other open session. Payments stay; revoked devices stay revoked.',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Session reopened.',
        ...json(reopenTableResponse, { data: { sessionId: staffBillExample.sessionId } }),
      },
      ...staffErrors,
      403: errorResponse('Only a manager or owner can reopen.', 'forbidden', 'Only a manager or owner can reopen a table'),
      404: errorResponse('No such session in this branch.', 'not_found', 'Table session not found'),
      409: errorResponse(
        'The session is already open, the reopen window passed, or another session is open.',
        'reopen_window_passed',
        'This table can no longer be reopened',
      ),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/s/orders/history',
    tags: ['staff billing'],
    summary: 'Order history for S8 and A9',
    description:
      'Section 16.7: today by default, with a business date or a from/to range, status, short code ' +
      'or table search and a keyset cursor. At most 50 rows per page.',
    security: [{ staffSession: [] }],
    request: {
      query: z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        status: z.string().optional(),
        q: z.string().max(50).optional(),
        cursor: z.uuid().optional(),
      }),
    },
    responses: {
      200: {
        description: 'Orders newest first with a next cursor when another page exists.',
        ...json(orderHistoryResponse, { data: orderHistoryExample }),
      },
      400: errorResponse('Query failed validation.', 'validation_failed', 'Invalid request'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/s/events',
    tags: ['realtime'],
    summary: 'Staff server-sent events',
    description:
      'Section 9: event stream for the branch channel. Events are order.created, order.updated, ' +
      'ticket.updated, table.updated, availability.changed and menu.changed with ids only. A ' +
      'heartbeat comment every 25 seconds; reconnect by reopening the stream.',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'text/event-stream of branch events.',
        content: { 'text/event-stream': { schema: { type: 'string' } } },
      },
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/c/events',
    tags: ['realtime'],
    summary: 'Customer device server-sent events',
    description:
      'Section 9: only events for this device session. Clients invalidate query keys and refetch ' +
      'rather than patching state from the payload.',
    security: [{ deviceSession: [] }],
    responses: {
      200: {
        description: 'text/event-stream of this device’s events.',
        content: { 'text/event-stream': { schema: { type: 'string' } } },
      },
      401: errorResponse(
        'No, expired or revoked device session.',
        'session_expired',
        'This table session ended, please scan the QR code on your table again',
      ),
    },
  });

  // -------------------------------------------------------------------------
  // Tables and QR codes (section 8.3, screen A5)
  // -------------------------------------------------------------------------

  const tableExample = {
    id: '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
    label: 'T1',
    active: true,
    qrUrl: 'https://pulse.example/t/8f3k2m9q1z',
  };

  registry.registerPath({
    method: 'get',
    path: '/api/a/tables',
    tags: ['admin tables'],
    summary: 'List tables with their QR links',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Tables of the staff member’s branch.',
        ...json(tablesResponse, { data: [tableExample] }),
      },
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/a/tables',
    tags: ['admin tables'],
    summary: 'Create a table',
    description: 'The label must be unique in the branch. A random QR token is generated.',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: createTableRequest } } } },
    responses: {
      201: { description: 'Table created.', ...json(tableResponse, { data: tableExample }) },
      400: errorResponse(
        'Body failed validation, or the label is already used in this branch.',
        'validation_failed',
        'Invalid request',
      ),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/a/tables/{id}',
    tags: ['admin tables'],
    summary: 'Rename or activate a table',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: updateTableRequest } } } },
    responses: {
      200: { description: 'Table updated.', ...json(tableResponse, { data: tableExample }) },
      400: errorResponse('Body failed validation, or the label is taken.', 'validation_failed', 'Invalid request'),
      404: errorResponse('No such table in this branch.', 'not_found', 'Table not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/a/tables/{id}/rotate-qr',
    tags: ['admin tables'],
    summary: 'Rotate a table’s QR token',
    description: 'The old printed code stops working at once and open device sessions are revoked.',
    security: [{ staffSession: [] }],
    responses: {
      200: { description: 'New token and QR link.', ...json(tableResponse, { data: tableExample }) },
      404: errorResponse('No such table in this branch.', 'not_found', 'Table not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/a/tables/{id}/qr.png',
    tags: ['admin tables'],
    summary: 'QR image for a table',
    description: 'PNG of the table link, ready to print on a table stand.',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'PNG image.',
        content: { 'image/png': { schema: { type: 'string', format: 'binary' } } },
      },
      404: errorResponse('No such table in this branch.', 'not_found', 'Table not found'),
      ...staffErrors,
    },
  });

  // -------------------------------------------------------------------------
  // Staff (section 8.3, screen A6)
  // -------------------------------------------------------------------------

  const staffExample = {
    id: '2b3c4d5e-6f70-4a8b-9c0d-1e2f3a4b5c6d',
    email: 'ali@pulse.pk',
    name: 'Ali Raza',
    role: 'floor',
    active: true,
    lastLoginAt: '2026-12-03T06:12:00.000Z',
    mustChangePassword: false,
  };

  registry.registerPath({
    method: 'get',
    path: '/api/a/users',
    tags: ['admin staff'],
    summary: 'List staff',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Everyone in the brand.',
        ...json(staffUsersResponse, { data: [staffExample] }),
      },
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/a/users',
    tags: ['admin staff'],
    summary: 'Create a staff account',
    description:
      'A temporary password is generated and returned once. The user is assigned to every ' +
      'branch of the brand and must change it at first sign-in. Only the owner can create an ' +
      'owner or manager.',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: createUserRequest } } } },
    responses: {
      201: {
        description: 'Account created.',
        ...json(createUserResponse, {
          data: { user: staffExample, temporaryPassword: 'Xz9-vQ2m-Kd4p' },
        }),
      },
      400: errorResponse(
        'Body failed validation, or the email is already in use.',
        'validation_failed',
        'Invalid request',
      ),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/a/users/{id}',
    tags: ['admin staff'],
    summary: 'Change a role or set active',
    description: 'Only the owner can change an owner or manager, or assign either role.',
    security: [{ staffSession: [] }],
    request: { body: { content: { 'application/json': { schema: updateUserRequest } } } },
    responses: {
      200: { description: 'Staff member updated.', ...json(staffUserResponse, { data: staffExample }) },
      400: errorResponse(
        'Body failed validation, or you tried to demote or deactivate yourself.',
        'validation_failed',
        'Invalid request',
      ),
      404: errorResponse('No such staff member in this brand.', 'not_found', 'Staff member not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/a/users/{id}/reset-password',
    tags: ['admin staff'],
    summary: 'Reset a staff password (owner)',
    description:
      'Returns a new temporary password once, forces a change at next sign-in and revokes every session.',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'New temporary password.',
        ...json(temporaryPasswordResponse, { data: { temporaryPassword: 'Xz9-vQ2m-Kd4p' } }),
      },
      404: errorResponse('No such staff member in this brand.', 'not_found', 'Staff member not found'),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/a/users/{id}/revoke-sessions',
    tags: ['admin staff'],
    summary: 'Revoke every session of a staff member (owner)',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Sessions revoked.',
        ...json(okResponse, { data: { ok: true } }),
      },
      404: errorResponse('No such staff member in this brand.', 'not_found', 'Staff member not found'),
      ...staffErrors,
    },
  });

  // -------------------------------------------------------------------------
  // Branch settings (section 8.3, screen A7, 16.3 and 16.12)
  // -------------------------------------------------------------------------

  const branchSettingsExample = {
    branch: {
      id: '5e4f3a2b-1c0d-4e8f-9a7b-6c5d4e3f2a1b',
      name: 'Pulse Gulberg',
      timezone: 'Asia/Karachi',
      taxRateBps: 0,
      taxInclusive: true,
    },
    brand: {
      id: '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d',
      name: 'Pulse Coffee',
      theme: 'forest',
      primaryColor: '#1f2937',
      logoUrl: null,
      showPoweredBy: true,
    },
    settings: {
      pendingOrderTtlMin: 10,
      maxOrderTotalMinor: 1000000,
      deviceIdleExpiryMin: 60,
      deviceHardExpiryMin: 240,
      sessionCreatesPerIpHour: 120,
      businessDayCutoffHour: 4,
      staleTableHours: 3,
      reopenWindowMin: 30,
      openingHours: { mon: { open: '08:00', close: '23:00' } },
    },
    taxRules: [
      { paymentMethod: 'cash', rateBps: 1600 },
      { paymentMethod: 'card', rateBps: 800 },
      { paymentMethod: 'wallet', rateBps: 800 },
      { paymentMethod: 'other', rateBps: 1600 },
    ],
  };

  registry.registerPath({
    method: 'get',
    path: '/api/a/branch-settings',
    tags: ['admin settings'],
    summary: 'Read branch and brand settings',
    security: [{ staffSession: [] }],
    responses: {
      200: {
        description: 'Settings, opening hours and tax rules by payment method.',
        ...json(branchSettingsResponse, { data: branchSettingsExample }),
      },
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/a/branch-settings',
    tags: ['admin settings'],
    summary: 'Update branch and brand settings',
    description:
      'Send any subset of the four sections. Expiry, the order cap, the session rate, the ' +
      'powered-by line and tax rules are owner only.',
    security: [{ staffSession: [] }],
    request: {
      body: { content: { 'application/json': { schema: updateBranchSettingsRequest } } },
    },
    responses: {
      200: {
        description: 'Settings after the update.',
        ...json(branchSettingsResponse, { data: branchSettingsExample }),
      },
      400: errorResponse(
        'Body failed validation, or the timezone is not an IANA name.',
        'validation_failed',
        'Invalid request',
      ),
      ...staffErrors,
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/a/reports/today',
    tags: ['admin reports'],
    summary: 'Today report for A1',
    description:
      'Section 16.6: business date in the branch timezone minus the cutoff hour, with tax and net ' +
      'paid split out (16.12). paid plus unpaid closes explains billed.',
    security: [{ staffSession: [] }],
    request: {
      query: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
    },
    responses: {
      200: { description: 'The business day’s numbers.', ...json(todayReportResponse, { data: todayExample }) },
      400: errorResponse('Query failed validation.', 'validation_failed', 'Invalid request'),
      ...staffErrors,
    },
  });

  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'BrewMez API',
      version: '1.0.0',
      description: 'R1 API. Every error uses the ErrorResponse envelope.',
    },
  });
}

export function formatOpenApiDocument(document: unknown): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}

export async function generateOpenApiFile(): Promise<string> {
  await mkdir(CONTRACT_DIR, { recursive: true });
  await writeFile(CONTRACT_PATH, formatOpenApiDocument(buildOpenApiDocument()), 'utf8');
  return CONTRACT_PATH;
}

export async function checkOpenApiFile(): Promise<void> {
  const expected = formatOpenApiDocument(buildOpenApiDocument());
  const actual = await readFile(CONTRACT_PATH, 'utf8');
  if (actual !== expected) {
    throw new Error('openapi.json is out of date. Run npm run openapi:generate.');
  }
}

const isCli = process.argv[1] !== undefined && pathToFileURL(process.argv[1]).href === import.meta.url;
if (isCli) {
  if (process.argv.includes('--check')) {
    await checkOpenApiFile();
    console.log('openapi.json is in sync');
  } else {
    console.log(`wrote ${await generateOpenApiFile()}`);
  }
}
