import { AppShell } from "@/components/app-shell";
import { SetupWizard } from "@/components/onboarding/setup-wizard";

export const metadata = { title: "Set up your shop" };

export default function SetupPage() {
  return (
    <AppShell requireOnboarded={false}>
      <SetupWizard />
    </AppShell>
  );
}
