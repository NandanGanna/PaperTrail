import { AppShell } from '@/components/AppShell';
import { OperationsDashboard } from '@/components/OperationsDashboard';

export default function HomePage() {
  return (
    <AppShell>
      <OperationsDashboard />
    </AppShell>
  );
}
