export type OutreachQueueStatus = "new" | "in_progress" | "complete" | "dismissed";

export interface OutreachRecord {
  id: string;
  name: string;
  email_address: string;
  phone_number: string;
  status: string; // raw DB value e.g. "pending", "callback_scheduled"
  appointment_date: string | null;
  call_attempts: number;
  scheduled_call_at: string | null;
  created_at: string;
  queue_status: OutreachQueueStatus;
}

export interface OutreachGroups {
  new: OutreachRecord[];
  in_progress: OutreachRecord[];
  complete: OutreachRecord[];
  dismissed: OutreachRecord[];
}
