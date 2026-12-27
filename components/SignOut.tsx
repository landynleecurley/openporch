import { LogOut } from 'lucide-react';
import { signOutAction } from '@/app/actions';
import { SidebarMenuButton } from '@/components/ui/sidebar';

export function SignOut() {
  return (
    <form action={signOutAction}>
      <SidebarMenuButton type="submit" tooltip="Sign out"><LogOut /><span>Sign out</span></SidebarMenuButton>
    </form>
  );
}
