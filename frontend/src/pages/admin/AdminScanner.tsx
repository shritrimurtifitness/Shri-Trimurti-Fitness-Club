import StaffScanner from "@/components/staff/StaffScanner";
import { AdminPageHeader } from "@/components/admin/AdminPrimitives";

export default function AdminScanner() {
  return (
    <div className="max-w-xl mx-auto space-y-6">
      <AdminPageHeader
        title="Scan Entry"
        description="Validate customer booking QR codes at the arena gate."
      />
      <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
        <StaffScanner />
      </div>
    </div>
  );
}
