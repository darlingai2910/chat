import { isAuthenticated, isUsingDefaultPasscode } from '@/lib/auth';
import { getRoomData } from '@/lib/db';
import { SupiOmmiApp } from '@/components/SupiOmmiApp';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const authenticated = await isAuthenticated();
  const demoHintAvailable = isUsingDefaultPasscode();
  const initialData = authenticated ? await getRoomData() : null;

  return (
    <SupiOmmiApp
      initialAuthenticated={authenticated}
      demoHintAvailable={demoHintAvailable}
      initialData={initialData}
    />
  );
}
