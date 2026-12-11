import LivePresence from "@/components/admin/LivePresence";
import { AdminPageHeader } from "@/components/admin/AdminPrimitives";

export default function AdminPresence() {
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Live Arena Presence"
        description="Active check-ins and real-time players currently inside the venue."
      />
      <LivePresence />
    </div>
  );
}
