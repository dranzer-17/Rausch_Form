export type QueueStatus = "new" | "in_progress" | "message_sent" | "complete" | "manual_follow_up";

export type CallDirection = "outbound" | "inbound";

export interface Lead {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  service_of_interest: string | null;
  preferred_location: string | null;
  source_campaign: string | null;
  appointment_type?: string | null;
  source?: string | null;
  scheduled_at?: string | null;
  scheduled_time?: string | null;
  call_status?: string | null;
  queue_status: QueueStatus;
  call_attempts: number;
  last_called_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeadGroups {
  new: Lead[];
  in_progress: Lead[];
  message_sent: Lead[];
  complete: Lead[];
  manual_follow_up: Lead[];
}

export interface LeadStats {
  total: number;
  today: number;
  new: number;
  in_progress: number;
  message_sent: number;
  complete: number;
  manual_follow_up: number;
}
