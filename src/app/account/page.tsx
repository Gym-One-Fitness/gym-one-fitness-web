import { AccessibilityPreview } from "@/components/accessibility-preview";
import { PortalPlaceholder } from "@/components/portal-placeholder";

export default function AccountPage() {
  return (
    <div className="flex flex-col gap-6">
      <PortalPlaceholder portal="account" />
      <AccessibilityPreview />
    </div>
  );
}
