import type { BrandTheme, BranchSettings, PaymentMethod, UpdateBranchSettingsRequest } from '@brewmez/shared';
import { PAYMENT_METHODS } from '@brewmez/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  ErrorState,
  Input,
  Loading,
  Section,
  Toggle,
} from '../../../components/ui';
import { api, errorMessage, fieldErrors } from '../../../lib/api';
import { bpsToPercent, minorToRupees, percentToBps, rupeesToMinor } from '../../../lib/money';
import { useMe } from '../../../lib/session';

const THEMES = {
  forest: 'Forest',
  espresso: 'Espresso',
  coast: 'Coastal Blue',
  night: 'Night',
} satisfies Record<BrandTheme, string>;

const DAYS = [
  ['mon', 'Monday'],
  ['tue', 'Tuesday'],
  ['wed', 'Wednesday'],
  ['thu', 'Thursday'],
  ['fri', 'Friday'],
  ['sat', 'Saturday'],
  ['sun', 'Sunday'],
] as const;

type Day = (typeof DAYS)[number][0];

interface DayHours {
  open: string;
  close: string;
  closed: boolean;
}

interface Form {
  branchName: string;
  timezone: string;
  primaryColor: string;
  logoUrl: string;
  showPoweredBy: boolean;
  pendingOrderTtlMin: string;
  maxOrderTotal: string;
  deviceIdleExpiryMin: string;
  deviceHardExpiryMin: string;
  sessionCreatesPerIpHour: string;
  businessDayCutoffHour: string;
  staleTableHours: string;
  reopenWindowMin: string;
  enforceHours: boolean;
  hours: Record<Day, DayHours>;
  tax: Record<PaymentMethod, string>;
}

function toForm(settings: BranchSettings): Form {
  const hours = {} as Record<Day, DayHours>;
  for (const [day] of DAYS) {
    const value = settings.settings.openingHours?.[day];
    hours[day] = {
      open: value?.open ?? '08:00',
      close: value?.close ?? '23:00',
      closed: !value,
    };
  }
  const tax = {} as Record<PaymentMethod, string>;
  for (const method of PAYMENT_METHODS) {
    tax[method] =
      bpsToPercent(settings.taxRules.find((rule) => rule.paymentMethod === method)?.rateBps ?? 0);
  }
  return {
    branchName: settings.branch.name,
    timezone: settings.branch.timezone,
    primaryColor: settings.brand.primaryColor,
    logoUrl: settings.brand.logoUrl ?? '',
    showPoweredBy: settings.brand.showPoweredBy,
    pendingOrderTtlMin: String(settings.settings.pendingOrderTtlMin),
    maxOrderTotal: minorToRupees(settings.settings.maxOrderTotalMinor),
    deviceIdleExpiryMin: String(settings.settings.deviceIdleExpiryMin),
    deviceHardExpiryMin: String(settings.settings.deviceHardExpiryMin),
    sessionCreatesPerIpHour: String(settings.settings.sessionCreatesPerIpHour),
    businessDayCutoffHour: String(settings.settings.businessDayCutoffHour),
    staleTableHours: String(settings.settings.staleTableHours),
    reopenWindowMin: String(settings.settings.reopenWindowMin),
    enforceHours: settings.settings.openingHours !== null,
    hours,
    tax,
  };
}

export function SettingsPage() {
  const queryClient = useQueryClient();
  const me = useMe();
  const isOwner = me.data?.user.role === 'owner';
  const settings = useQuery({
    queryKey: ['branch-settings'],
    queryFn: () => api.get<BranchSettings>('/api/a/branch-settings'),
  });

  const [form, setForm] = useState<Form | null>(null);
  const [choice, setChoice] = useState<BrandTheme | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const edited = useRef(false);

  useEffect(() => {
    // Saving one section returns every section, which must not undo edits still being made.
    if (settings.data && !edited.current) setForm(toForm(settings.data));
  }, [settings.data]);

  const save = useMutation({
    mutationFn: (value: { patch: UpdateBranchSettingsRequest; section: string }) =>
      api.patch<BranchSettings>('/api/a/branch-settings', value.patch).then((data) => ({
        data,
        section: value.section,
      })),
    onSuccess: (result) => {
      queryClient.setQueryData(['branch-settings'], result.data);
      if (result.section === 'theme') {
        setChoice(null);
        void queryClient.invalidateQueries({ queryKey: ['me'] });
      }
      setSaved(result.section);
    },
  });

  if (settings.isPending) return <Loading />;
  if (settings.isError) return <ErrorState error={settings.error} onRetry={() => settings.refetch()} />;

  if (!form) return <Loading />;
  const current = settings.data.brand.theme;
  const field = fieldErrors(save.error);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    edited.current = true;
    setForm((current) => (current ? { ...current, [key]: value } : current));
  };

  const taxRules = PAYMENT_METHODS.map((method) => ({
    paymentMethod: method,
    rateBps: percentToBps(form.tax[method]),
  }));
  const orderingNumbers = [
    form.pendingOrderTtlMin,
    form.businessDayCutoffHour,
    form.staleTableHours,
    form.reopenWindowMin,
    form.deviceIdleExpiryMin,
    form.deviceHardExpiryMin,
    form.sessionCreatesPerIpHour,
  ];
  const maxOrderMinor = rupeesToMinor(form.maxOrderTotal);

  const openingHours = form.enforceHours
    ? Object.fromEntries(
        DAYS.filter(([day]) => !form.hours[day].closed).map(([day]) => [
          day,
          { open: form.hours[day].open, close: form.hours[day].close },
        ]),
      )
    : null;

  const saveSection = (section: string, patch: UpdateBranchSettingsRequest) => {
    setSaved(null);
    save.mutate({ patch, section });
  };

  return (
    <div className="space-y-4">
      <h1 className="page-title">Settings</h1>

      {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
      {!isOwner && (
        <Alert tone="info">
          Fields marked owner only are locked for managers: expiry, order cap and the powered-by line.
        </Alert>
      )}

      {isOwner && (
        <Section title="Theme" description="Choose a palette for this brand across the customer menu, staff stations and admin panel.">
          <fieldset disabled={save.isPending} className="grid min-w-0 grid-cols-2 gap-4 md:grid-cols-4">
            <legend className="sr-only">Brand theme</legend>
            {(Object.keys(THEMES) as BrandTheme[]).map((key) => (
              <label key={key} className="grid min-w-0 cursor-pointer gap-2 rounded-2xl border border-stone-300 p-2 has-checked:border-brand-600 has-checked:outline-2 has-checked:outline-brand-600">
                <span aria-hidden="true" data-theme={key} className="flex h-16 overflow-hidden rounded-xl border border-stone-200">
                  <span className="flex-1 bg-brand-900" />
                  <span className="flex-1 bg-brand-600" />
                  <span className="flex-1 bg-canvas" />
                  <span className="flex-1 bg-apricot" />
                </span>
                <span className="flex min-h-10 items-center gap-2 px-2 text-sm font-semibold">
                  <input className="size-5 shrink-0" type="radio" name="theme" value={key}
                    checked={(choice ?? current) === key}
                    onChange={() => { setChoice(key); setSaved(null); }} />
                  {THEMES[key]}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span role="status" className="text-sm text-stone-700">
              {saved === 'theme' ? 'Saved. ' : ''}Active theme: {THEMES[current]}
            </span>
            <Button disabled={save.isPending || !choice || choice === current}
              onClick={() => choice && saveSection('theme', { brand: { theme: choice } })}>
              {save.isPending && save.variables.section === 'theme' ? 'Saving…' : 'Save theme'}
            </Button>
          </div>
        </Section>
      )}

      <Section title="Branch" description="The name customers see, and the timezone for opening hours and reports.">
        <div className="grid gap-2 md:grid-cols-2">
          <Input
            label="Branch name"
            value={form.branchName}
            onChange={(event) => set('branchName', event.target.value)}
            error={field['branch.name']?.[0]}
          />
          <Input
            label="Timezone"
            value={form.timezone}
            onChange={(event) => set('timezone', event.target.value)}
            error={field['branch.timezone']?.[0]}
            hint="IANA name, for example Asia/Karachi"
          />
        </div>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-green-700">{saved === 'branch' ? 'Saved' : ''}</span>
          <Button
            disabled={save.isPending || !form.branchName.trim()}
            onClick={() =>
              saveSection('branch', {
                branch: {
                  name: form.branchName.trim(),
                  timezone: form.timezone.trim(),
                },
              })
            }
          >
            Save branch
          </Button>
        </div>
      </Section>

      <Section title="Brand">
        <div className="grid gap-2 md:grid-cols-3">
          <Input
            label="Colour"
            value={form.primaryColor}
            onChange={(event) => set('primaryColor', event.target.value)}
            error={field['brand.primaryColor']?.[0]}
            hint="#1f2937"
          />
          <Input
            label="Logo URL"
            value={form.logoUrl}
            onChange={(event) => set('logoUrl', event.target.value)}
            error={field['brand.logoUrl']?.[0]}
          />
          <div className="flex items-end pb-2">
            <Toggle
              label="Show Powered by line (owner only)"
              checked={form.showPoweredBy}
              disabled={!isOwner}
              onChange={(value) => set('showPoweredBy', value)}
            />
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-green-700">{saved === 'brand' ? 'Saved' : ''}</span>
          <Button
            disabled={save.isPending}
            onClick={() =>
              saveSection('brand', {
                brand: {
                  primaryColor: form.primaryColor.trim(),
                  logoUrl: form.logoUrl.trim() === '' ? null : form.logoUrl.trim(),
                  ...(isOwner ? { showPoweredBy: form.showPoweredBy } : {}),
                },
              })
            }
          >
            Save brand
          </Button>
        </div>
      </Section>

      <Section title="Ordering and tables">
        <div className="grid gap-2 md:grid-cols-3">
          <Input
            label="Pending order lifetime (minutes)"
            type="number"
            min={1}
            max={60}
            value={form.pendingOrderTtlMin}
            onChange={(event) => set('pendingOrderTtlMin', event.target.value)}
          />
          <Input
            label="Maximum order total (Rs., owner only)"
            inputMode="decimal"
            value={form.maxOrderTotal}
            disabled={!isOwner}
            onChange={(event) => set('maxOrderTotal', event.target.value)}
            error={maxOrderMinor === null ? 'Enter an amount' : undefined}
          />
          <Input
            label="Device session expiry (minutes, owner only)"
            type="number"
            min={10}
            max={240}
            value={form.deviceIdleExpiryMin}
            disabled={!isOwner}
            onChange={(event) => set('deviceIdleExpiryMin', event.target.value)}
          />
          <Input
            label="Device hard expiry (minutes, owner only)"
            type="number"
            min={60}
            max={720}
            value={form.deviceHardExpiryMin}
            disabled={!isOwner}
            onChange={(event) => set('deviceHardExpiryMin', event.target.value)}
          />
          <Input
            label="Device sessions per IP per hour (owner only)"
            type="number"
            min={1}
            value={form.sessionCreatesPerIpHour}
            disabled={!isOwner}
            onChange={(event) => set('sessionCreatesPerIpHour', event.target.value)}
          />
          <Input
            label="Business day cutoff hour"
            type="number"
            min={0}
            max={12}
            value={form.businessDayCutoffHour}
            onChange={(event) => set('businessDayCutoffHour', event.target.value)}
            hint="Sales after midnight count to the previous day."
          />
          <Input
            label="Stale table after (hours)"
            type="number"
            min={1}
            max={12}
            value={form.staleTableHours}
            onChange={(event) => set('staleTableHours', event.target.value)}
          />
          <Input
            label="Reopen window (minutes)"
            type="number"
            min={5}
            max={240}
            value={form.reopenWindowMin}
            onChange={(event) => set('reopenWindowMin', event.target.value)}
          />
        </div>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-green-700">{saved === 'ordering' ? 'Saved' : ''}</span>
          <Button
            disabled={
              save.isPending ||
              maxOrderMinor === null ||
              orderingNumbers.some((value) => !/^\d+$/.test(value.trim()))
            }
            onClick={() =>
              saveSection('ordering', {
                settings: {
                  pendingOrderTtlMin: Number(form.pendingOrderTtlMin),
                  businessDayCutoffHour: Number(form.businessDayCutoffHour),
                  staleTableHours: Number(form.staleTableHours),
                  reopenWindowMin: Number(form.reopenWindowMin),
                  ...(isOwner
                    ? {
                        maxOrderTotalMinor: maxOrderMinor!,
                        deviceIdleExpiryMin: Number(form.deviceIdleExpiryMin),
                        deviceHardExpiryMin: Number(form.deviceHardExpiryMin),
                        sessionCreatesPerIpHour: Number(form.sessionCreatesPerIpHour),
                      }
                    : {}),
                },
              })
            }
          >
            Save ordering
          </Button>
        </div>
      </Section>

      <Section title="Opening hours" description="Outside these hours the menu is visible but ordering is closed.">
        <Toggle
          label="Enforce opening hours"
          checked={form.enforceHours}
          onChange={(value) => set('enforceHours', value)}
        />
        <div className="mt-4 space-y-2">
          {DAYS.map(([day, label]) => (
            <div key={day} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="w-24 text-stone-700">{label}</span>
              <Toggle
                label="Closed"
                checked={form.hours[day].closed}
                disabled={!form.enforceHours}
                onChange={(closed) =>
                  set('hours', {
                    ...form.hours,
                    [day]: { ...form.hours[day], closed },
                  })
                }
              />
              <input
                type="time"
                aria-label={`${label} opens`}
                className="rounded-md border border-stone-300 px-2 py-2 text-sm disabled:bg-stone-100"
                value={form.hours[day].open}
                disabled={!form.enforceHours || form.hours[day].closed}
                onChange={(event) =>
                  set('hours', {
                    ...form.hours,
                    [day]: { ...form.hours[day], open: event.target.value },
                  })
                }
              />
              <span className="text-stone-600">to</span>
              <input
                type="time"
                aria-label={`${label} closes`}
                className="rounded-md border border-stone-300 px-2 py-2 text-sm disabled:bg-stone-100"
                value={form.hours[day].close}
                disabled={!form.enforceHours || form.hours[day].closed}
                onChange={(event) =>
                  set('hours', {
                    ...form.hours,
                    [day]: { ...form.hours[day], close: event.target.value },
                  })
                }
              />
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-green-700">{saved === 'hours' ? 'Saved' : ''}</span>
          <Button
            disabled={save.isPending}
            onClick={() => saveSection('hours', { settings: { openingHours } })}
          >
            Save hours
          </Button>
        </div>
      </Section>

      <Section title="Tax by payment method (owner only)" description="Rates applied when the table is paid.">
        <div className="grid gap-2 md:grid-cols-4">
          {PAYMENT_METHODS.map((method) => (
            <Input
              key={method}
              label={`${method} %`}
              inputMode="decimal"
              value={form.tax[method]}
              disabled={!isOwner}
              onChange={(event) => set('tax', { ...form.tax, [method]: event.target.value })}
              error={percentToBps(form.tax[method]) === null ? 'Enter 0 to 100' : undefined}
            />
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-green-700">{saved === 'tax' ? 'Saved' : ''}</span>
          <Button
            disabled={
              save.isPending || !isOwner || taxRules.some((rule) => rule.rateBps === null)
            }
            onClick={() =>
              saveSection('tax', {
                taxRules: taxRules.map((rule) => ({ ...rule, rateBps: rule.rateBps! })),
              })
            }
          >
            Save tax rules
          </Button>
        </div>
      </Section>
    </div>
  );
}
