import { AccessibilityPreview } from "@/components/accessibility-preview";
import { PortalPlaceholder } from "@/components/portal-placeholder";

export function AccountPreviewContent() {
  return (
    <div className="flex flex-col gap-[24px] sm:gap-6">
      <PortalPlaceholder portal="account" />
      <AccessibilityPreview />
    </div>
  );
}
