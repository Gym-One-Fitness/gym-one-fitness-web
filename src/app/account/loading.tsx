import { StatusMessage } from "@/components/ui/status-message";

export default function AccountLoading() {
  return (
    <div className="flex flex-col gap-4">
      <StatusMessage tone="status" busy title="Loading your account" description="Checking your session and reading the fictional Foundation account." />
    </div>
  );
}
