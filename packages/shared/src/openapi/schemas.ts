import { z } from 'zod';
import {
  ERROR_CODES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_PREFS,
  STAFF_ROLES,
  STATIONS,
  TICKET_STATUSES,
} from '../constants.js';

export const healthResponseSchema = z.object({
  data: z.object({ status: z.literal('ok') }),
});

export const errorResponseSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string(),
    fields: z.record(z.string(), z.array(z.string())).optional(),
  }),
});

export const loginRequestSchema = z
  .object({
    email: z.email().max(320),
    password: z.string().min(1).max(200),
  })
  .strict();

export const changePasswordRequestSchema = z
  .object({
    currentPassword: z.string().min(1).max(200),
    newPassword: z.string().min(10).max(200),
  })
  .strict();

export const brandThemeSchema = z.enum(['forest', 'espresso', 'coast', 'night']);
export type BrandTheme = z.infer<typeof brandThemeSchema>;

export const authSessionSchema = z.object({
  user: z.object({
    id: z.uuid(),
    email: z.string(),
    name: z.string(),
    role: z.enum(STAFF_ROLES),
    mustChangePassword: z.boolean(),
  }),
  brand: z.object({ id: z.uuid(), name: z.string(), theme: brandThemeSchema }),
  branches: z.array(z.object({ id: z.uuid(), name: z.string() })),
});

export const authSessionResponseSchema = z.object({ data: authSessionSchema });

export const okResponseSchema = z.object({ data: z.object({ ok: z.literal(true) }) });

export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;
export type AuthSession = z.infer<typeof authSessionSchema>;

// ---------------------------------------------------------------------------
// Menu (section 6.5). Money fields are integer minor units, never floats.
// ---------------------------------------------------------------------------

const nameSchema = z.string().trim().min(1).max(100);
const minorUnitsSchema = z.number().int().min(0);
const paymentMethodSchema = z.enum(PAYMENT_METHODS);

export const taxRuleSchema = z
  .object({ paymentMethod: paymentMethodSchema, rateBps: z.number().int().min(0).max(10000) })
  .strict();

export const stationSchema = z.enum(STATIONS);

export const categorySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  station: stationSchema,
  sortOrder: z.number().int(),
  active: z.boolean(),
});

export const itemSizeSchema = z.object({
  id: z.uuid(),
  itemId: z.uuid(),
  name: z.string(),
  priceMinor: minorUnitsSchema,
  sortOrder: z.number().int(),
  isDefault: z.boolean(),
  active: z.boolean(),
});

export const menuOptionSchema = z.object({
  id: z.uuid(),
  groupId: z.uuid(),
  name: z.string(),
  priceDeltaMinor: minorUnitsSchema,
  sortOrder: z.number().int(),
  active: z.boolean(),
});

export const optionGroupSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  minSelect: z.number().int(),
  maxSelect: z.number().int(),
  sortOrder: z.number().int(),
  active: z.boolean(),
  options: z.array(menuOptionSchema),
});

export const menuItemSchema = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  imageUrl: z.string().nullable(),
  sortOrder: z.number().int(),
  active: z.boolean(),
  sizes: z.array(itemSizeSchema),
  optionGroups: z.array(optionGroupSchema),
});

export const categoriesResponseSchema = z.object({ data: z.array(categorySchema) });
export const categoryResponseSchema = z.object({ data: categorySchema });
export const itemsResponseSchema = z.object({ data: z.array(menuItemSchema) });
export const itemResponseSchema = z.object({ data: menuItemSchema });
export const itemSizeResponseSchema = z.object({ data: itemSizeSchema });
export const optionGroupsResponseSchema = z.object({ data: z.array(optionGroupSchema) });
export const optionGroupResponseSchema = z.object({ data: optionGroupSchema });
export const menuOptionResponseSchema = z.object({ data: menuOptionSchema });

export const createCategoryRequestSchema = z
  .object({ name: nameSchema, station: stationSchema })
  .strict();

export const updateCategoryRequestSchema = z
  .object({
    name: nameSchema.optional(),
    station: stationSchema.optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const reorderCategoriesRequestSchema = z
  .object({ ids: z.array(z.uuid()).min(1).max(200) })
  .strict();

export const createItemSizeInputSchema = z
  .object({
    name: nameSchema,
    priceMinor: minorUnitsSchema,
    isDefault: z.boolean().optional(),
    sortOrder: z.number().int().min(0).optional(),
  })
  .strict();

export const createItemRequestSchema = z
  .object({
    name: nameSchema,
    categoryId: z.uuid(),
    description: z.string().max(1000).optional(),
    imageUrl: z.url().max(2048).optional(),
    sizes: z.array(createItemSizeInputSchema).min(1).max(20),
  })
  .strict();

export const updateItemRequestSchema = z
  .object({
    name: nameSchema.optional(),
    categoryId: z.uuid().optional(),
    description: z.string().max(1000).nullable().optional(),
    imageUrl: z.url().max(2048).nullable().optional(),
    active: z.boolean().optional(),
    optionGroupIds: z.array(z.uuid()).max(50).optional(),
  })
  .strict();

export const addItemSizeRequestSchema = createItemSizeInputSchema;

export const updateItemSizeRequestSchema = z
  .object({
    name: nameSchema.optional(),
    priceMinor: minorUnitsSchema.optional(),
    isDefault: z.boolean().optional(),
    active: z.boolean().optional(),
    sortOrder: z.number().int().min(0).optional(),
  })
  .strict();

export const createOptionGroupRequestSchema = z
  .object({
    name: nameSchema,
    minSelect: z.number().int().min(0).optional(),
    maxSelect: z.number().int().min(1).optional(),
    sortOrder: z.number().int().min(0).optional(),
  })
  .strict();

export const updateOptionGroupRequestSchema = z
  .object({
    name: nameSchema.optional(),
    minSelect: z.number().int().min(0).optional(),
    maxSelect: z.number().int().min(1).optional(),
    sortOrder: z.number().int().min(0).optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const createOptionRequestSchema = z
  .object({
    name: nameSchema,
    priceDeltaMinor: minorUnitsSchema,
    sortOrder: z.number().int().min(0).optional(),
  })
  .strict();

export const updateOptionRequestSchema = z
  .object({
    name: nameSchema.optional(),
    priceDeltaMinor: minorUnitsSchema.optional(),
    sortOrder: z.number().int().min(0).optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const availabilityRequestSchema = z.object({ available: z.boolean() }).strict();

export const itemAvailabilitySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  categoryName: z.string(),
  active: z.boolean(),
  available: z.boolean(),
});

export const optionAvailabilitySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  groupName: z.string(),
  active: z.boolean(),
  available: z.boolean(),
});

export const availabilityResponseSchema = z.object({
  data: z.object({
    items: z.array(itemAvailabilitySchema),
    options: z.array(optionAvailabilitySchema),
  }),
});

export const availabilityUpdateResponseSchema = z.object({
  data: z.object({ id: z.uuid(), available: z.boolean() }),
});

// ---------------------------------------------------------------------------
// Customer entry and menu (section 8.1, screens C1–C3, 16.3)
// ---------------------------------------------------------------------------

export const ORDERING_REASONS = ['paused', 'outside_hours', 'none'] as const;
export type OrderingReason = (typeof ORDERING_REASONS)[number];

export const createDeviceSessionRequestSchema = z
  .object({
    qrToken: z.string().trim().min(1).max(200),
    clientDeviceId: z.string().trim().min(8).max(128),
  })
  .strict();

export const orderingStateSchema = z.object({
  open: z.boolean(),
  reason: z.enum(ORDERING_REASONS),
  message: z.string(),
});

export const customerBrandSchema = z.object({
  name: z.string(),
  logoUrl: z.string().nullable(),
  primaryColor: z.string(),
  showPoweredBy: z.boolean(),
});

export const deviceSessionSchema = z.object({
  brand: customerBrandSchema,
  branchName: z.string(),
  tableLabel: z.string(),
  currency: z.string(),
  ordering: orderingStateSchema,
  /** 16.12: the cart shows the tax note from these rules. */
  taxRules: z.array(taxRuleSchema),
});

export const deviceSessionResponseSchema = z.object({ data: deviceSessionSchema });

export const customerSizeSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  priceMinor: minorUnitsSchema,
  isDefault: z.boolean(),
});

export const customerOptionSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  priceDeltaMinor: minorUnitsSchema,
  available: z.boolean(),
});

export const customerOptionGroupSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  minSelect: z.number().int(),
  maxSelect: z.number().int(),
  options: z.array(customerOptionSchema),
});

export const customerItemSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  imageUrl: z.string().nullable(),
  available: z.boolean(),
  sizes: z.array(customerSizeSchema),
  optionGroups: z.array(customerOptionGroupSchema),
});

export const customerCategorySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  items: z.array(customerItemSchema),
});

export const customerMenuSchema = z.object({
  theme: brandThemeSchema,
  currency: z.string(),
  ordering: orderingStateSchema,
  categories: z.array(customerCategorySchema),
});

export const customerMenuResponseSchema = z.object({ data: customerMenuSchema });

export type Ordering = z.infer<typeof orderingStateSchema>;
export type DeviceSession = z.infer<typeof deviceSessionSchema>;
export type CustomerMenu = z.infer<typeof customerMenuSchema>;
export type CustomerItem = z.infer<typeof customerItemSchema>;
export type CustomerCategory = z.infer<typeof customerCategorySchema>;
export type CustomerOptionGroup = z.infer<typeof customerOptionGroupSchema>;

// ---------------------------------------------------------------------------
// Orders (section 8.1, 7.2 and 16.7). Money is always integer minor units.
// ---------------------------------------------------------------------------

export const placeOrderLineRequestSchema = z
  .object({
    itemId: z.uuid(),
    sizeId: z.uuid(),
    quantity: z.number().int().min(1).max(20),
    optionIds: z.array(z.uuid()).max(50),
    note: z.string().trim().max(200).optional(),
  })
  .strict();

export const placeOrderRequestSchema = z
  .object({
    items: z.array(placeOrderLineRequestSchema).min(1).max(30),
    note: z.string().trim().max(300).optional(),
    paymentPref: z.enum(PAYMENT_PREFS),
  })
  .strict();

export const orderItemOptionSchema = z.object({
  name: z.string(),
  priceDeltaMinor: minorUnitsSchema,
});

export const orderItemSchema = z.object({
  id: z.uuid(),
  itemId: z.uuid(),
  sizeId: z.uuid(),
  optionIds: z.array(z.uuid()),
  itemName: z.string(),
  sizeName: z.string(),
  quantity: z.number().int(),
  unitPriceMinor: minorUnitsSchema,
  lineTotalMinor: minorUnitsSchema,
  voided: z.boolean(),
  note: z.string().nullable(),
  options: z.array(orderItemOptionSchema),
});

export const orderTicketSchema = z.object({
  id: z.uuid(),
  station: z.enum(STATIONS),
  status: z.enum(TICKET_STATUSES),
});

export const orderSchema = z.object({
  id: z.uuid(),
  shortCode: z.string(),
  status: z.enum(ORDER_STATUSES),
  paymentPref: z.enum(PAYMENT_PREFS),
  subtotalMinor: minorUnitsSchema,
  discountMinor: minorUnitsSchema,
  taxMinor: minorUnitsSchema,
  totalMinor: minorUnitsSchema,
  note: z.string().nullable(),
  createdAt: z.string(),
  expiresAt: z.string(),
  rejectReason: z.string().nullable(),
  items: z.array(orderItemSchema),
  tickets: z.array(orderTicketSchema),
});

export const orderResponseSchema = z.object({ data: orderSchema });
export const ordersResponseSchema = z.object({ data: z.array(orderSchema) });

export type PlaceOrderRequest = z.infer<typeof placeOrderRequestSchema>;
export type PlaceOrderLineRequest = z.infer<typeof placeOrderLineRequestSchema>;
export type Order = z.infer<typeof orderSchema>;
export type OrderItem = z.infer<typeof orderItemSchema>;
export type OrderTicket = z.infer<typeof orderTicketSchema>;

// ---------------------------------------------------------------------------
// Staff floor, approval and realtime (7.3, 7.4, 9, 16.3 and 16.5)
// ---------------------------------------------------------------------------

export const rejectOrderRequestSchema = z
  .object({
    reason: z.enum(['table_empty', 'item_unavailable', 'duplicate_order', 'other']),
    note: z.string().trim().max(200).optional(),
  })
  .strict();

export const orderingRequestSchema = z.object({ enabled: z.boolean() }).strict();

export const staffOrderRequestSchema = z
  .object({
    tableId: z.uuid(),
    items: z.array(placeOrderLineRequestSchema).min(1).max(30),
    note: z.string().trim().max(300).optional(),
    paymentPref: z.enum(PAYMENT_PREFS),
  })
  .strict();

export const floorPendingOrderSchema = orderSchema.extend({
  tableId: z.uuid(),
  tableLabel: z.string(),
  deviceSessionId: z.uuid().nullable(),
  deviceLabel: z.string(),
  /** S6 needs the id to block; staff-entered orders have no device. */
  clientDeviceId: z.string().nullable(),
  deviceFirstSeenAt: z.string().nullable(),
  newDevice: z.boolean(),
  minutesWaiting: z.number().int(),
});

export const blockDeviceRequestSchema = z
  .object({
    clientDeviceId: z.string().trim().min(8).max(128),
    reason: z.string().trim().max(200).optional(),
    /** S6 offers 1 hour, 24 hours or 7 days; 7.7 defaults to 24 hours. */
    durationHours: z.union([z.literal(1), z.literal(24), z.literal(168)]).optional(),
  })
  .strict();

export const floorTableSchema = z.object({
  id: z.uuid(),
  label: z.string(),
  state: z.enum(['empty', 'occupied', 'ready']),
  runningTotalMinor: minorUnitsSchema,
  minutesOpen: z.number().int().nullable(),
  readyCount: z.number().int(),
  /** 16.4: open longer than stale_table_hours with no new activity. */
  stale: z.boolean(),
});

export const floorReadyTicketSchema = z.object({
  id: z.uuid(),
  orderId: z.uuid(),
  shortCode: z.string(),
  tableId: z.uuid(),
  tableLabel: z.string(),
  station: z.enum(STATIONS),
  status: z.enum(TICKET_STATUSES),
});

export const floorSchema = z.object({
  orderingEnabled: z.boolean(),
  currency: z.string(),
  pending: z.array(floorPendingOrderSchema),
  tables: z.array(floorTableSchema),
  readyTickets: z.array(floorReadyTicketSchema),
});

export const floorResponseSchema = z.object({ data: floorSchema });

// Stations (7.4, 8.2, screen S3)
export const ticketStatusRequestSchema = z
  .object({ to: z.enum(['preparing', 'ready', 'served']) })
  .strict();

export const stationTicketLineSchema = z.object({
  id: z.uuid(),
  quantity: z.number().int(),
  itemName: z.string(),
  sizeName: z.string(),
  note: z.string().nullable(),
  options: z.array(z.string()),
});

export const stationTicketSchema = z.object({
  id: z.uuid(),
  orderId: z.uuid(),
  shortCode: z.string(),
  tableLabel: z.string(),
  station: z.enum(STATIONS),
  status: z.enum(TICKET_STATUSES),
  createdAt: z.string(),
  minutesWaiting: z.number().int(),
  items: z.array(stationTicketLineSchema),
});

export const stationTicketsResponseSchema = z.object({ data: z.array(stationTicketSchema) });
export const stationTicketResponseSchema = z.object({ data: stationTicketSchema });

export type RejectOrderRequest = z.infer<typeof rejectOrderRequestSchema>;
export type OrderingRequest = z.infer<typeof orderingRequestSchema>;
export type TicketStatusRequest = z.infer<typeof ticketStatusRequestSchema>;
export type StationTicket = z.infer<typeof stationTicketSchema>;
export type StationTicketLine = z.infer<typeof stationTicketLineSchema>;
export type StaffOrderRequest = z.infer<typeof staffOrderRequestSchema>;
export type FloorPendingOrder = z.infer<typeof floorPendingOrderSchema>;
export type FloorTable = z.infer<typeof floorTableSchema>;
export type FloorReadyTicket = z.infer<typeof floorReadyTicketSchema>;
export type Floor = z.infer<typeof floorSchema>;
export type BlockDeviceRequest = z.infer<typeof blockDeviceRequestSchema>;

// ---------------------------------------------------------------------------
// Tables and QR codes (section 8.3, screen A5)
// ---------------------------------------------------------------------------

export const tableSchema = z.object({
  id: z.uuid(),
  label: z.string(),
  active: z.boolean(),
  /** Customer entry point printed in the QR code. */
  qrUrl: z.url(),
});

export const tablesResponseSchema = z.object({ data: z.array(tableSchema) });
export const tableResponseSchema = z.object({ data: tableSchema });

export const createTableRequestSchema = z.object({ label: nameSchema }).strict();

export const updateTableRequestSchema = z
  .object({ label: nameSchema.optional(), active: z.boolean().optional() })
  .strict();

// ---------------------------------------------------------------------------
// Staff (section 8.3, screen A6). The temporary password is returned once.
// ---------------------------------------------------------------------------

export const staffUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string(),
  role: z.enum(STAFF_ROLES),
  active: z.boolean(),
  lastLoginAt: z.string().nullable(),
  mustChangePassword: z.boolean(),
});

export const staffUsersResponseSchema = z.object({ data: z.array(staffUserSchema) });
export const staffUserResponseSchema = z.object({ data: staffUserSchema });

export const createUserRequestSchema = z
  .object({
    email: z.email().max(320),
    name: nameSchema,
    role: z.enum(STAFF_ROLES),
  })
  .strict();

export const createUserResponseSchema = z.object({
  data: z.object({ user: staffUserSchema, temporaryPassword: z.string() }),
});

export const updateUserRequestSchema = z
  .object({ role: z.enum(STAFF_ROLES).optional(), active: z.boolean().optional() })
  .strict();

export const temporaryPasswordResponseSchema = z.object({
  data: z.object({ temporaryPassword: z.string() }),
});

// ---------------------------------------------------------------------------
// Branch settings (section 8.3, screen A7, 16.3 and 16.12)
// ---------------------------------------------------------------------------

const timeOfDaySchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

export const openingHoursDaySchema = z
  .object({ open: timeOfDaySchema, close: timeOfDaySchema })
  .strict();

export const openingHoursSchema = z
  .object({
    mon: openingHoursDaySchema.optional(),
    tue: openingHoursDaySchema.optional(),
    wed: openingHoursDaySchema.optional(),
    thu: openingHoursDaySchema.optional(),
    fri: openingHoursDaySchema.optional(),
    sat: openingHoursDaySchema.optional(),
    sun: openingHoursDaySchema.optional(),
  })
  .strict();

export const branchSettingsSchema = z.object({
  branch: z.object({
    id: z.uuid(),
    name: z.string(),
    timezone: z.string(),
    taxRateBps: z.number().int(),
    taxInclusive: z.boolean(),
  }),
  brand: z.object({
    id: z.uuid(),
    name: z.string(),
    theme: brandThemeSchema,
    primaryColor: z.string(),
    logoUrl: z.string().nullable(),
    showPoweredBy: z.boolean(),
  }),
  settings: z.object({
    pendingOrderTtlMin: z.number().int(),
    maxOrderTotalMinor: minorUnitsSchema,
    deviceIdleExpiryMin: z.number().int(),
    deviceHardExpiryMin: z.number().int(),
    sessionCreatesPerIpHour: z.number().int(),
    businessDayCutoffHour: z.number().int(),
    staleTableHours: z.number().int(),
    reopenWindowMin: z.number().int(),
    openingHours: openingHoursSchema.nullable(),
  }),
  taxRules: z.array(taxRuleSchema),
});

export const branchSettingsResponseSchema = z.object({ data: branchSettingsSchema });

export const updateBranchSettingsRequestSchema = z
  .object({
    branch: z
      .object({
        name: nameSchema,
        timezone: z.string().trim().min(1).max(64),
        taxRateBps: z.number().int().min(0).max(10000),
        taxInclusive: z.boolean(),
      })
      .partial()
      .strict()
      .optional(),
    brand: z
      .object({
        theme: brandThemeSchema,
        primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #1f2937'),
        logoUrl: z.url().max(2048).nullable(),
        showPoweredBy: z.boolean(),
      })
      .partial()
      .strict()
      .optional(),
    settings: z
      .object({
        pendingOrderTtlMin: z.number().int().min(1).max(60),
        maxOrderTotalMinor: minorUnitsSchema,
        deviceIdleExpiryMin: z.number().int().min(10).max(240),
        deviceHardExpiryMin: z.number().int().min(60).max(720),
        sessionCreatesPerIpHour: z.number().int().min(1).max(10000),
        businessDayCutoffHour: z.number().int().min(0).max(12),
        staleTableHours: z.number().int().min(1).max(12),
        reopenWindowMin: z.number().int().min(5).max(240),
        openingHours: openingHoursSchema.nullable(),
      })
      .partial()
      .strict()
      .optional(),
    taxRules: z.array(taxRuleSchema).max(4).optional(),
  })
  .strict();

export type AdminTable = z.infer<typeof tableSchema>;
export type CreateTableRequest = z.infer<typeof createTableRequestSchema>;
export type UpdateTableRequest = z.infer<typeof updateTableRequestSchema>;
export type StaffUser = z.infer<typeof staffUserSchema>;
export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;
export type UpdateUserRequest = z.infer<typeof updateUserRequestSchema>;
export type OpeningHours = z.infer<typeof openingHoursSchema>;
export type TaxRule = z.infer<typeof taxRuleSchema>;
export type BranchSettings = z.infer<typeof branchSettingsSchema>;
export type UpdateBranchSettingsRequest = z.infer<typeof updateBranchSettingsRequestSchema>;

export type Category = z.infer<typeof categorySchema>;
export type ItemSize = z.infer<typeof itemSizeSchema>;
export type MenuOption = z.infer<typeof menuOptionSchema>;
export type OptionGroup = z.infer<typeof optionGroupSchema>;
export type MenuItem = z.infer<typeof menuItemSchema>;
export type CreateItemRequest = z.infer<typeof createItemRequestSchema>;
export type UpdateItemRequest = z.infer<typeof updateItemRequestSchema>;
export type ItemAvailability = z.infer<typeof itemAvailabilitySchema>;
export type OptionAvailability = z.infer<typeof optionAvailabilitySchema>;

// ---------------------------------------------------------------------------
// Billing, Today and order history (7.5, 8.1, 8.2, 16.1, 16.4, 16.6, 16.12)
// ---------------------------------------------------------------------------

const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const voidLineRequestSchema = z
  .object({ reason: z.string().trim().min(1).max(200) })
  .strict();

const paidCloseSchema = z
  .object({
    method: paymentMethodSchema,
    amountMinor: minorUnitsSchema,
    externalReceiptRef: z.string().trim().max(40).optional(),
  })
  .strict();

const noPaymentCloseSchema = z
  .object({
    reason: z.enum(['no_payment', 'abandoned']),
    note: z.string().trim().min(1).max(300),
  })
  .strict();

/** 16.4: the body is either a paid close or a no-payment close. */
export const closeTableRequestSchema = z.union([paidCloseSchema, noPaymentCloseSchema]);
export type CloseTableRequest = z.infer<typeof closeTableRequestSchema>;

export const closeTableResponseSchema = z.object({
  data: z.object({
    sessionId: z.uuid(),
    totalMinor: minorUnitsSchema,
    closeReason: z.enum(['paid', 'no_payment', 'abandoned']),
    closedAt: z.string(),
  }),
});

export const reopenTableResponseSchema = z.object({
  data: z.object({ sessionId: z.uuid() }),
});

export const paymentSummarySchema = z.object({
  method: paymentMethodSchema,
  subtotalMinor: minorUnitsSchema,
  taxMinor: minorUnitsSchema,
  amountMinor: minorUnitsSchema,
  createdAt: z.string(),
});

export const payOptionSchema = z.object({
  method: paymentMethodSchema,
  subtotalMinor: minorUnitsSchema,
  taxMinor: minorUnitsSchema,
  totalMinor: minorUnitsSchema,
});

export const customerBillSchema = z.object({
  sessionId: z.uuid(),
  currency: z.string(),
  orders: z.array(orderSchema),
  /** Subtotal of accepted and completed orders; tax is added at payment (16.12). */
  totalMinor: minorUnitsSchema,
  taxRules: z.array(taxRuleSchema),
});
export const customerBillResponseSchema = z.object({ data: customerBillSchema });

export const staffBillOrderSchema = orderSchema.extend({ deviceLabel: z.string() });

export const staffBillSchema = z.object({
  sessionId: z.uuid(),
  tableId: z.uuid(),
  tableLabel: z.string(),
  openedAt: z.string(),
  currency: z.string(),
  orders: z.array(staffBillOrderSchema),
  payments: z.array(paymentSummarySchema),
  subtotalMinor: minorUnitsSchema,
  remainingSubtotalMinor: minorUnitsSchema,
  pendingOrders: z.number().int(),
  payOptions: z.array(payOptionSchema),
  taxRules: z.array(taxRuleSchema),
});
export const staffBillResponseSchema = z.object({ data: staffBillSchema });

export const recentlyClosedSessionSchema = z.object({
  id: z.uuid(),
  tableId: z.uuid(),
  tableLabel: z.string(),
  closedAt: z.string(),
  totalMinor: minorUnitsSchema,
  closeReason: z.enum(['paid', 'no_payment', 'abandoned']),
  reopenable: z.boolean(),
});
export const recentlyClosedSessionsResponseSchema = z.object({
  data: z.array(recentlyClosedSessionSchema),
});

export const orderHistoryItemSchema = z.object({
  id: z.uuid(),
  shortCode: z.string(),
  status: z.enum(ORDER_STATUSES),
  tableLabel: z.string(),
  deviceLabel: z.string(),
  paymentPref: z.enum(PAYMENT_PREFS),
  totalMinor: minorUnitsSchema,
  createdAt: z.string(),
  acceptedByName: z.string().nullable(),
});

export const orderHistorySchema = z.object({
  orders: z.array(orderHistoryItemSchema),
  nextCursor: z.uuid().nullable(),
});
export const orderHistoryResponseSchema = z.object({ data: orderHistorySchema });

export const orderHistoryQuerySchema = z
  .object({
    date: dateStringSchema.optional(),
    from: dateStringSchema.optional(),
    to: dateStringSchema.optional(),
    status: z.enum(ORDER_STATUSES).optional(),
    q: z.string().trim().max(50).optional(),
    cursor: z.uuid().optional(),
  })
  .strict();

export const staffOrderDetailSchema = orderSchema.extend({
  tableLabel: z.string(),
  deviceLabel: z.string(),
  acceptedByName: z.string().nullable(),
  rejectedByName: z.string().nullable(),
  payments: z.array(paymentSummarySchema),
});
export const staffOrderDetailResponseSchema = z.object({ data: staffOrderDetailSchema });

export const todayReportSchema = z.object({
  businessDate: dateStringSchema,
  currency: z.string(),
  paidMinor: minorUnitsSchema,
  taxCollectedMinor: minorUnitsSchema,
  netPaidMinor: minorUnitsSchema,
  billedMinor: minorUnitsSchema,
  voidedMinor: minorUnitsSchema,
  ordersCount: z.number().int(),
  averageOrderMinor: minorUnitsSchema,
  unpaidCloses: z.object({ count: z.number().int(), totalMinor: minorUnitsSchema }),
  topItems: z.array(
    z.object({ name: z.string(), quantity: z.number().int(), revenueMinor: minorUnitsSchema }),
  ),
  byMethod: z.array(
    z.object({
      method: paymentMethodSchema,
      amountMinor: minorUnitsSchema,
      taxMinor: minorUnitsSchema,
      count: z.number().int(),
    }),
  ),
});
export const todayReportResponseSchema = z.object({ data: todayReportSchema });

export type CustomerBill = z.infer<typeof customerBillSchema>;
export type StaffBill = z.infer<typeof staffBillSchema>;
export type StaffBillOrder = z.infer<typeof staffBillOrderSchema>;
export type RecentlyClosedSession = z.infer<typeof recentlyClosedSessionSchema>;
export type OrderHistory = z.infer<typeof orderHistorySchema>;
export type OrderHistoryItem = z.infer<typeof orderHistoryItemSchema>;
export type OrderHistoryQuery = z.infer<typeof orderHistoryQuerySchema>;
export type StaffOrderDetail = z.infer<typeof staffOrderDetailSchema>;
export type TodayReport = z.infer<typeof todayReportSchema>;
export type VoidLineRequest = z.infer<typeof voidLineRequestSchema>;
