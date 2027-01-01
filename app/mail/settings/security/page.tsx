import type { Metadata } from 'next';
import { CopyBox, Status } from '@/components/Guide';
import { Rows, Row, SettingsPage } from '@/components/settings/Page';
import { Passkeys } from '@/components/settings/Passkeys';
import { ChangeCode, ChangePassword, Devices } from '@/components/settings/Security';
import { getDevices, getOwner, requireUser } from '@/lib/auth';
import { DEMO } from '@/lib/config';
import { getPasskeys } from '@/lib/passkeys';

export const metadata: Metadata = { title: 'Password and security' };

export default async function SecurityPage() {
  await requireUser();
  if (DEMO) {
    return (
      <SettingsPage slug="security">
        <Status is="note" title="The demo has no sign-in">In your own copy you add passkeys and change your password and authenticator app here, see every device that&apos;s signed in, and sign them out.</Status>
      </SettingsPage>
    );
  }
  const [owner, devices, passkeys] = await Promise.all([getOwner(), getDevices(), getPasskeys()]);
  const here = owner?.made === 'setup';
  return (
    <SettingsPage slug="security">
      <Rows>
        <Row id="password" name="Password" about={here ? "You'll need the one you have now." : 'Set where this copy runs, not here.'}>{here && <ChangePassword />}</Row>
        <Row id="authenticator" name="Authenticator app" about={owner?.secret ? 'On. Signing in with your password also takes a code from it.' : 'Off. Signing in only takes your password.'}>{here && <ChangeCode />}</Row>
      </Rows>
      {!here && (
        <Status is="note" title="To change either of them">
          <p>Run this in the project&apos;s folder. It makes a new password and a new code to scan{process.env.VERCEL ? '. Then deploy again.' : ', and prints the values to set. Then start the app again.'}</p>
          <CopyBox text={process.env.VERCEL ? 'npm run password -- --vercel' : 'npm run password'} />
        </Status>
      )}
      <Passkeys passkeys={passkeys} askCode={!!owner?.secret} />
      <Devices devices={devices} />
    </SettingsPage>
  );
}
