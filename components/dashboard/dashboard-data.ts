export type LeadStage = 'new' | 'cadence' | 'attention' | 'booked' | 'closed';
export type LeadType = 'Physical Therapy' | 'Rx Massage' | 'Pelvic Health PT' | 'StretchFix' | 'Wellness Program' | 'Chiropractic Services' | 'General inquiry' | 'Other';

export type Lead = {
  id: string;
  display_id: string;
  full_name: string;
  phone: string | null;
  email?: string | null;
  source: string;
  status: string;
  stage: LeadStage;
  cadence_state: string;
  needs_review: boolean;
  review_reason: string | null;
  next_event_id: number | null;
  next_event_status?: string | null;
  next_step: string | null;
  next_channel: string | null;
  next_scheduled_for: string | null;
  created_at: string;
  last_contacted_at: string | null;
  location?: string;
  cadence_progress?: number;
  cadence_total?: number;
  cadence_version_name?: string | null;
  owner?: string;
  owner_user_id?: string | null;
  date_of_birth?: string;
  referred_by?: string;
  lead_type?: LeadType;
  is_test?: boolean;
  number_block?: NumberBlock | null;
};

// Set when the lead's phone is on the do-not-contact list. Calls and texts to
// it never go out, whatever stage the lead is in.
export type NumberBlock = {
  reason: string | null;
  source: string | null;
  blocked_at: string;
};

export type CadenceStep = {
  id?: number;
  step_order: number;
  day_offset: number;
  channel: 'call' | 'sms';
  key?: string;
  description: string;
  is_active: boolean;
  sms_body: string | null;
};

export type CadenceVersion = {
  id: number;
  practice_id: number;
  lead_id: string | null;
  scope: 'global' | 'lead';
  version_number: number;
  name: string;
  status: 'draft' | 'active' | 'archived' | 'deleted';
  source_version_id: number | null;
  activated_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  steps: CadenceStep[];
};

export type LeadCreateInput = {
  idempotency_key: string;
  first_name: string;
  last_name: string;
  phone: string;
  email: string | null;
  date_of_birth: string;
  referred_by: string | null;
  lead_type: LeadType;
  location: string;
  contact_consent: true;
};

export type Metrics = {
  total_leads: number;
  messages_sent: number;
  messages_delivered: number;
  messages_failed: number;
  messages_pending: number;
  messages_delivery_rate: number | null;
  calls_completed: number;
  calls_completion_rate: number | null;
  calls_reached_rate: number | null;
  voice_minutes: number;
  voice_seconds: number;
  voice_cost: number;
  calls_logged: number;
  /** "Booked visits": appointments with status 'scheduled' (old rescheduled slots and cancels excluded). */
  booked_appointments: number;
  staff_handoffs: number;
  review_rate: number | null;
  /** "Booked leads": share of leads in stage booked. */
  booked_rate: number | null;
};

// ---- Calendar (live Tebra visits mirrored in the appointments table) ----

/** DB status normalised for the UI. NULL, confirmed, checked_in, etc. all read as 'scheduled'. */
export type AppointmentStatus = 'scheduled' | 'rescheduled' | 'cancelled';

/** An active clinic (table clinics). `label` is the lead-form location name. */
export type Clinic = { name: string; tebra_location_id: number; label: string };

/** A Tebra provider (table clinicians). */
export type Clinician = { tebra_provider_id: number; full_name: string; degree: string | null; active: boolean };

export type CalendarAppointment = {
  id: string;
  tebra_appointment_id: string | null;
  lead_id: string | null;
  /** '/leads/<uuid>', or null to hide "View case". */
  case_href: string | null;
  /** Display only; never log it. */
  patient_name: string;
  /** YYYY-MM-DD in clinic time. */
  date: string;
  start_utc: string;
  end_utc: string;
  duration_minutes: number;
  /** Clinic.name, or 'Other location'. */
  clinic: string;
  clinician_id: number | null;
  /** null -> UI shows 'Unassigned'. */
  clinician_name: string | null;
  /** 'evaluation' | 'follow_up' | raw value. */
  visit_type: string;
  /** 'Evaluation' | 'Follow up' | cleaned raw value. */
  visit_label: string;
  /** Case title, e.g. 'Physical Therapy'. */
  service: string;
  status: AppointmentStatus;
  rescheduled_from_id: string | null;
  rescheduled_to_id: string | null;
  /** appointments.created_at */
  booked_at: string | null;
  booked_by: 'Outbound AI agent' | 'Inbound AI agent' | null;
  /** 'View booking call': '/leads/<id>/conversations/calls[?call=<inbound call id>]', or null to hide it. */
  booking_call_href: string | null;
};

// ---- Lead workspace: calls, texts, timeline ----

/** 'rescheduled' / 'cancelled' come only from inbound calls that moved or cancelled a visit. */
export type CallOutcome = 'booked' | 'rescheduled' | 'cancelled' | 'no_answer' | 'needs_staff' | 'answered';
export type CallOutcomeLabel = 'Booked' | 'Rescheduled' | 'Cancelled' | 'No answer' | 'Needs staff' | 'Answered';

export type TranscriptMessage = { role: 'agent' | 'patient'; text: string; at_seconds: number | null };

export type CallSession = {
  id: string;
  direction: 'outbound' | 'inbound';
  started_at: string;
  /** null -> UI shows '—'. */
  duration_seconds: number | null;
  outcome: CallOutcome;
  outcome_label: CallOutcomeLabel;
  summary: string | null;
  facts: Array<{ label: string; value: string }>;
  /** Full call transcript (call_logs / inbound_calls.transcript); null when none was saved (older calls, no-answer). Lead detail only, never in the snapshot. */
  transcript: TranscriptMessage[] | null;
};

/** One text in the lead's SMS thread (sms_conversations + notification_log). */
export type LeadMessage = {
  id: string;
  direction: 'inbound' | 'outbound';
  occurred_at: string;
  /** Text body when stored. Confirmation texts only have a log entry, so body is null. */
  body: string | null;
  /** Plain name of the text, e.g. 'Intro text', 'Booking confirmation'. */
  label: string;
  delivery_status: 'received' | 'delivered' | 'failed';
  /** Plain-language reason when delivery_status is 'failed'. Never contains a phone number. */
  failure_reason: string | null;
};

export type TimelineCategory = 'lead' | 'calls' | 'texts' | 'bookings' | 'staff';

export type TimelineEntry = {
  id: string;
  category: TimelineCategory;
  occurred_at: string;
  title: string;
  detail: string | null;
  actor: string;
  tone: 'default' | 'success' | 'danger' | 'warning';
  /** e.g. View transcript / View in calendar. href is relative to the dashboard base. */
  link: { label: string; href: string } | null;
};

export type Snapshot = {
  counts: Record<LeadStage, number>;
  leads: Lead[];
  /** All statuses, appointment_date >= appointments_from. */
  appointments: CalendarAppointment[];
  /**
   * First day (YYYY-MM-DD, clinic time) the live calendar has data for: LA today minus
   * APPOINTMENT_WINDOW_DAYS. Older visits exist only in Tebra. Absent before the first live load.
   */
  appointments_from?: string;
  clinics: Clinic[];
  clinicians: Clinician[];
  cadence: Array<Record<string, unknown>>;
  templates: Array<Record<string, unknown>>;
  /** Demo only (cadence studio). */
  providers: Array<Record<string, unknown>>;
  system: Record<string, number>;
  metrics?: Metrics;
  metrics_by_location?: Record<string, Metrics>;
  generated_at?: string;
};

export type LeadDetail = {
  lead: Record<string, unknown> & { id: string; full_name: string; display_id: string };
  events: Array<Record<string, unknown>>;
  /** Oldest first (chat order). */
  messages: LeadMessage[];
  /** Newest first. */
  calls: CallSession[];
  /** Newest first by start. */
  appointments: CalendarAppointment[];
  /** The visit the hero card shows (see pickNextVisit), or null. */
  next_visit_id: string | null;
  /** Newest first. Drives the Activity tab. */
  timeline: TimelineEntry[];
  history: Array<Record<string, unknown>>;
  /** Demo store only (cadence/admin previews). Live details use `timeline`. */
  activity?: ActivityEntry[];
  cadence_actions?: Array<Record<string, unknown>>;
  cadence_version?: CadenceVersion | null;
};

export type ActivityEntry = {
  id: string;
  action: string;
  occurred_at: string;
  actor_type: 'employee' | 'automation';
  actor_name: string;
  category: 'employee' | 'calls' | 'messages' | 'appointments' | 'cadence';
  title: string;
  details: Record<string, unknown>;
};

export type StaffMember = {
  user_id: string;
  employee_id: string;
  display_name: string;
  role: 'super_admin' | 'employee';
};

export const emptySnapshot: Snapshot = {
  counts: { new: 0, cadence: 0, attention: 0, booked: 0, closed: 0 },
  leads: [],
  appointments: [],
  clinics: [],
  clinicians: [],
  cadence: [],
  templates: [],
  providers: [],
  system: { provider_queue: 0, handoff_queue: 0, unknown_events: 0, review_queue: 0 },
};
