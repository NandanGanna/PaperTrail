import { currentStaff } from '@/lib/staff';
import { REFERENCE_DATE_ISO } from '@/lib/config';
import { AppShell } from './AppShell';
import { StaffLogin } from './StaffLogin';

export async function StaffPage({ children }: { children: React.ReactNode }) {
  const name = await currentStaff();
  if (!name) return <StaffLogin />;
  return <AppShell name={name} referenceDate={REFERENCE_DATE_ISO}>{children}</AppShell>;
}
