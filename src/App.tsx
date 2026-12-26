import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { DashboardPage } from '@/pages/DashboardPage';
import { ParticipantsPage } from '@/pages/ParticipantsPage';
import { ProgrammesPage } from '@/pages/ProgrammesPage';
import { SupportRecordsPage } from '@/pages/SupportRecordsPage';
import { AttendancePage } from '@/pages/AttendancePage';
import { ObservationsPage } from '@/pages/ObservationsPage';
import { FeesPage } from '@/pages/FeesPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { SettingsPage } from '@/pages/SettingsPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/participants" element={<ParticipantsPage />} />
          <Route path="/programmes" element={<ProgrammesPage />} />
          <Route path="/support-records" element={<SupportRecordsPage />} />
          <Route path="/attendance" element={<AttendancePage />} />
          <Route path="/observations" element={<ObservationsPage />} />
          <Route path="/fees" element={<FeesPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
