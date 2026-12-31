import { currentVisitor } from '@/lib/staff';
import { REFERENCE_DATE_ISO } from '@/lib/config';
import { AppShell } from './AppShell';
import { StaffLogin } from './StaffLogin';

export async function StaffPage({ children }: { children: React.ReactNode }) {
  const visitor = await currentVisitor();
  if (!visitor) return <StaffLogin />;
  return <AppShell name={visitor.name} referenceDate={REFERENCE_DATE_ISO}>{children}</AppShell>;
}
