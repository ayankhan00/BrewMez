import { lazy, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchMenu } from './lib/customer-api';
import { currentTableToken } from './lib/table';
import { useTheme } from './lib/theme';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Loading } from './components/ui';
import { AdminLayout } from './features/admin/AdminLayout';
import { LoginPage } from './features/admin/LoginPage';
import { TodayPage } from './features/admin/TodayPage';
import { ItemEditorPage } from './features/admin/menu/ItemEditorPage';
import { MenuPage } from './features/admin/menu/MenuPage';
import { OptionGroupsPage } from './features/admin/option-groups/OptionGroupsPage';
import { SettingsPage } from './features/admin/settings/SettingsPage';
import { StaffPage } from './features/admin/staff/StaffPage';
import { BillPage } from './features/customer/BillPage';
import { CartPage } from './features/customer/CartPage';
import { CustomerMenuPage } from './features/customer/CustomerMenuPage';
import { EntryPage } from './features/customer/EntryPage';
import { OrderDetailPage, OrdersPage } from './features/customer/OrdersPage';
import { ScanScreen } from './features/customer/ScanScreen';
import { FloorPage } from './features/staff/FloorPage';
import { AvailabilityPage } from './features/staff/AvailabilityPanel';
import { NewOrderPage } from './features/staff/NewOrderPage';
import { OrderDetailPage as StaffOrderDetailPage, OrderHistoryPage } from './features/staff/OrderHistoryPage';
import { StaffLayout } from './features/staff/StaffLayout';
import { StaffLoginPage } from './features/staff/StaffLoginPage';
import { StationPage } from './features/staff/StationPage';
import { TableBillPage } from './features/staff/TableBillPage';

// Keep the QR renderer off customer and staff devices until someone opens Tables.
const TablesPage = lazy(() => import('./features/admin/tables/TablesPage').then(module => ({
  default: module.TablesPage,
})));

function CustomerTheme() {
  const token = currentTableToken();
  const menu = useQuery({
    queryKey: ['customer-menu', token],
    queryFn: () => fetchMenu(token!),
    enabled: Boolean(token),
    select: (data) => data.theme,
    retry: false,
  });
  useTheme(menu.data);
  return <Outlet />;
}

export function App() {
  return (
    <Routes>
      {/* Customer area (section 10.1) */}
      <Route
        path="/"
        element={
          <ScanScreen
            title="Scan to order"
            message="Scan the QR code on your table to see the menu."
          />
        }
      />
      <Route path="/t/:qrToken" element={<EntryPage />} />
      <Route element={<CustomerTheme />}>
      <Route path="/menu" element={<CustomerMenuPage />} />
      <Route path="/cart" element={<CartPage />} />
      <Route path="/orders" element={<OrdersPage />} />
      <Route path="/orders/:id" element={<OrderDetailPage />} />
      <Route path="/bill" element={<BillPage />} />
      </Route>

      {/* Admin area */}
      <Route path="/admin/login" element={<LoginPage />} />
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<Navigate to="today" replace />} />
        <Route path="today" element={<TodayPage />} />
        <Route path="menu" element={<MenuPage />} />
        <Route path="menu/items/:id" element={<ItemEditorPage />} />
        <Route path="option-groups" element={<OptionGroupsPage />} />
        <Route path="tables" element={<Suspense fallback={<Loading label="Loading tables" />}><TablesPage /></Suspense>} />
        <Route path="orders" element={<OrderHistoryPage mode="admin" />} />
        <Route
          path="orders/:id"
          element={<StaffOrderDetailPage backTo="/admin/orders" />}
        />
        <Route path="staff" element={<StaffPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      {/* Staff area (section 10.2) */}
      <Route path="/staff/login" element={<StaffLoginPage />} />
      <Route path="/staff" element={<StaffLayout />}>
        <Route index element={<Navigate to="floor" replace />} />
        <Route path="floor" element={<FloorPage />} />
        <Route path="tables/:id" element={<TableBillPage />} />
        <Route path="orders" element={<OrderHistoryPage mode="staff" />} />
        <Route path="orders/:id" element={<StaffOrderDetailPage backTo="/staff/orders" />} />
        <Route path="new-order" element={<NewOrderPage />} />
        <Route path="availability" element={<AvailabilityPage />} />
        <Route path="bar" element={<StationPage />} />
        <Route path="kitchen" element={<StationPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
