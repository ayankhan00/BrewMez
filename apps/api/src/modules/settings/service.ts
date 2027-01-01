import type { BranchSettings, PaymentMethod, UpdateBranchSettingsRequest } from '@brewmez/shared';
import { PAYMENT_METHODS } from '@brewmez/shared';
import { withTransaction } from '../../db/tx.js';
import { ApiError } from '../../middleware/error.js';
import type { SettingsRow } from './repository.js';
import * as repository from './repository.js';

function toSettings(row: SettingsRow, rules: { rateBps: number; paymentMethod: PaymentMethod }[]): BranchSettings {
  return {
    branch: {
      id: row.branchId,
      name: row.branchName,
      timezone: row.timezone,
      taxRateBps: row.taxRateBps,
      taxInclusive: row.taxInclusive,
    },
    brand: {
      id: row.brandId,
      name: row.brandName,
      theme: row.theme,
      primaryColor: row.primaryColor,
      logoUrl: row.logoUrl,
      showPoweredBy: row.showPoweredBy,
    },
    settings: {
      pendingOrderTtlMin: row.pendingOrderTtlMin,
      maxOrderTotalMinor: Number(row.maxOrderTotalMinor),
      deviceIdleExpiryMin: row.deviceIdleExpiryMin,
      deviceHardExpiryMin: row.deviceHardExpiryMin,
      sessionCreatesPerIpHour: row.sessionCreatesPerIpHour,
      businessDayCutoffHour: row.businessDayCutoffHour,
      staleTableHours: row.staleTableHours,
      reopenWindowMin: row.reopenWindowMin,
      openingHours: row.openingHours,
    },
    // Every method is returned, so the editor shows the full set even before a rule exists.
    taxRules: PAYMENT_METHODS.map((method) => ({
      paymentMethod: method,
      rateBps: rules.find((rule) => rule.paymentMethod === method)?.rateBps ?? 0,
    })),
  };
}

function invalid(message: string, field: string): ApiError {
  return new ApiError('validation_failed', 'Invalid request', { [field]: [message] });
}

export async function getSettings(brandId: string, branchId: string): Promise<BranchSettings> {
  await repository.ensureBranchSettings(branchId);
  const row = await repository.findSettings(brandId, branchId);
  if (!row) throw new ApiError('not_found', 'Branch not found');
  return toSettings(row, await repository.listTaxRules(branchId));
}

export async function updateSettings(input: {
  brandId: string;
  branchId: string;
  patch: UpdateBranchSettingsRequest;
}): Promise<BranchSettings> {
  const { patch } = input;

  if (patch.branch?.timezone !== undefined) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: patch.branch.timezone });
    } catch {
      throw invalid('Use an IANA timezone such as Asia/Karachi', 'branch.timezone');
    }
  }
  if (patch.taxRules) {
    const methods = patch.taxRules.map((rule) => rule.paymentMethod);
    if (new Set(methods).size !== methods.length) {
      throw invalid('Each payment method can appear once', 'taxRules');
    }
  }

  await repository.ensureBranchSettings(input.branchId);
  await withTransaction(async (client) => {
    if (patch.branch) await repository.saveBranch(client, input.brandId, input.branchId, patch.branch);
    if (patch.brand) await repository.saveBrand(client, input.brandId, patch.brand);
    if (patch.settings) await repository.saveSettings(client, input.branchId, patch.settings);
    for (const rule of patch.taxRules ?? []) {
      await repository.saveTaxRule(client, input.branchId, rule);
    }
  });

  return getSettings(input.brandId, input.branchId);
}
