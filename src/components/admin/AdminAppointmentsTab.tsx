import { X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { formatDisplayTime, formatPrice } from "@/lib/booking-schedule";
import type { AppointmentRecord } from "@/lib/shop-models";
import { cancelAppointmentByAdmin } from "@/lib/vesa-store";

interface AdminAppointmentsTabProps {
  appointments: AppointmentRecord[];
  onChanged: () => Promise<void>;
}

export function AdminAppointmentsTab({ appointments, onChanged }: AdminAppointmentsTabProps) {
  async function handleCancel(apt: AppointmentRecord) {
    await cancelAppointmentByAdmin(apt);
    await onChanged();
    toast.success("Appointment cancelled and slot reopened");
  }

  return (
    <div className="space-y-3">
      <h2 className="text-2xl font-semibold text-foreground">
        Appointments ({appointments.length})
      </h2>
      {appointments.length === 0 ? (
        <p className="rounded-md border border-border bg-card p-6 text-sm text-muted-foreground">
          No appointments booked yet.
        </p>
      ) : (
        <div className="divide-y divide-border rounded-md border border-border bg-card">
          {appointments.map((apt) => (
            <div key={apt.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold tracking-wider text-brass uppercase">
                    {apt.confirmationCode}
                  </span>
                  <span className="font-semibold text-card-foreground">
                    {apt.date} · {formatDisplayTime(apt.startTime)}–{formatDisplayTime(apt.endTime)}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {apt.serviceName} with {apt.barberName} ({formatPrice(apt.priceCents)})
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {apt.customerName} · {apt.customerPhone}
                  {apt.customerEmail ? ` · ${apt.customerEmail}` : ""}
                  {apt.status === "cancelled" ? " · Cancelled" : ""}
                </p>
                {apt.notes && <p className="text-xs text-muted-foreground">Note: {apt.notes}</p>}
              </div>
              {apt.status === "confirmed" && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => handleCancel(apt)}
                  className="gap-1 text-destructive"
                >
                  <X className="size-3.5" />
                  Cancel slot
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}