import { redirect } from "next/navigation";
import { optionalUser } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/config";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await optionalUser();
  if (!user) redirect("/login?callbackUrl=/dashboard");

  let unreadCount = 0;
  try {
    await connectDb();
    unreadCount = await Models.Notification.countDocuments({ userId: user.id, read: false });
  } catch {
    unreadCount = 0;
  }

  async function handleSignOut() {
    "use server";
    await signOut({ redirectTo: "/" });
  }

  return (
    <DashboardShell user={user} signOutAction={handleSignOut} unreadNotifications={unreadCount}>
      {children}
    </DashboardShell>
  );
}
