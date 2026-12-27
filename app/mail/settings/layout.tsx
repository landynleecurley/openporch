import { SettingsTabs } from '@/components/SettingsTabs';
import { SidebarTrigger } from '@/components/ui/sidebar';

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="grid max-w-3xl gap-4 px-3 pt-3 pb-16 md:px-7">
        <div className="flex items-center gap-1.5 md:-ml-2">
          <SidebarTrigger className="size-8 text-muted-foreground max-md:size-10" />
          <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        </div>
        <SettingsTabs />
        {children}
      </div>
    </div>
  );
}
