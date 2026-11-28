import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getPublicSettings } from "@/lib/settings";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const settings = await getPublicSettings();
  return (
    <AppShell user={user} settings={settings}>
      {children}
    </AppShell>
  );
}
