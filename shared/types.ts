export const ROLES = ['ADMIN', 'MANAGER', 'EXECUTIVE'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = { ADMIN: 'Admin', MANAGER: 'Manager', EXECUTIVE: 'Sales executive' };

export const STAGES = [
  'NEW', 'CONTACTED', 'SITE_VISIT', 'QUOTATION', 'NEGOTIATION', 'WON', 'LOST',
] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  NEW: 'New', CONTACTED: 'Contacted', SITE_VISIT: 'Site visit', QUOTATION: 'Quotation',
  NEGOTIATION: 'Negotiation', WON: 'Won', LOST: 'Lost',
};

export const DISPOSITIONS = [
  'INTERESTED', 'CALL_BACK', 'VISIT_BOOKED', 'NO_ANSWER', 'NOT_INTERESTED', 'WRONG_NUMBER',
] as const;
export type Disposition = (typeof DISPOSITIONS)[number];

export const DISPOSITION_LABEL: Record<Disposition, string> = {
  INTERESTED: 'Interested', CALL_BACK: 'Call back later', VISIT_BOOKED: 'Visit booked',
  NO_ANSWER: 'No answer', NOT_INTERESTED: 'Not interested', WRONG_NUMBER: 'Wrong number',
};

export const CALL_STATUSES = ['CONNECTED', 'NOT_ANSWERED', 'MISSED', 'REJECTED'] as const;
export type CallStatus = (typeof CALL_STATUSES)[number];
export const CALL_STATUS_LABEL: Record<CallStatus, string> = {
  CONNECTED: 'Connected', NOT_ANSWERED: 'Not answered', MISSED: 'Missed', REJECTED: 'Declined',
};
export type Direction = 'OUTGOING' | 'INCOMING';

export interface Employee {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: Role;
  active: boolean;
  onDuty: boolean;
  dutyStartedAt?: string | null;
  dutyEndedAt?: string | null;
  consentAt?: string | null;
  consentVersion?: string | null;
  deviceModel?: string | null;
  lastSyncAt?: string | null;
  battery?: number | null;
  lastLat?: number | null;
  lastLng?: number | null;
  lastLocationAt?: string | null;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  phoneKey: string;
  email?: string | null;
  city?: string | null;
  source?: string | null;
  requirement?: string | null;
  value?: number | null;
  stage: Stage;
  ownerId: string;
  nextFollowUpAt?: string | null;
  lastContactedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Call {
  id: string;
  leadId: string;
  leadName: string;
  phone: string;
  ownerId: string;
  direction: Direction;
  status: CallStatus;
  startedAt: string;
  /** Local calendar day (YYYY-MM-DD), used to look calls up by date. */
  day: string;
  durationSec: number;
  recordingKey?: string | null;
  voiceNoteKey?: string | null;
  disposition?: Disposition | null;
  note?: string | null;
}

export interface Activity {
  id: string;
  leadId: string;
  actorId: string;
  actorName: string;
  type: 'CREATED' | 'STAGE' | 'NOTE' | 'ASSIGNED' | 'OUTCOME' | 'UPDATED';
  text: string;
  at: string;
}

export interface LocationPoint {
  id: string;
  employeeId: string;
  at: string;
  lat: number;
  lng: number;
  accuracy?: number | null;
  expiresAt: number;
}

export interface Device {
  /** SHA-256 of the device token. The token itself is never stored. */
  id: string;
  employeeId: string;
  model: string;
  registeredAt: string;
  revoked: boolean;
}

/** Short-lived bookkeeping: request counters, retry keys, import jobs and cache versions. Expires by itself. */
export interface SystemRow {
  id: string;
  /** JSON text. */
  body?: string | null;
  count?: number | null;
  /** Seconds since 1970, when the database may delete the row. */
  expiresAt: number;
}

export interface Tables {
  Employee: Employee;
  Lead: Lead;
  Call: Call;
  Activity: Activity;
  LocationPoint: LocationPoint;
  Device: Device;
  System: SystemRow;
}
export type TableName = keyof Tables;

export interface LeadInput {
  id?: string;
  name: string;
  phone: string;
  email?: string | null;
  city?: string | null;
  source?: string | null;
  requirement?: string | null;
  value?: number | null;
  stage?: Stage;
  ownerId?: string;
  nextFollowUpAt?: string | null;
}

export interface OutcomeInput {
  leadId: string;
  callId?: string | null;
  disposition?: Disposition | null;
  note?: string | null;
  stage?: Stage | null;
  nextFollowUpAt?: string | null;
}

export interface ImportResult {
  created: number;
  duplicates: number;
  invalid: number;
}

export interface ImportJob {
  id: string;
  status: 'WAITING' | 'DONE' | 'FAILED';
  result?: ImportResult;
}

/** Every operation the CRM offers, with its input and output. */
export interface Ops {
  me: { in: void; out: Employee };
  listEmployees: { in: void; out: Employee[] };
  createEmployee: { in: { name: string; email: string; phone?: string; role: Role }; out: Employee };
  updateEmployee: { in: { id: string; name?: string; phone?: string; role?: Role; active?: boolean }; out: Employee };
  listLeads: { in: { cursor?: string | null }; out: { items: Lead[]; cursor: string | null } };
  getLead: { in: { id: string }; out: { lead: Lead; calls: Call[]; activities: Activity[] } };
  saveLead: { in: LeadInput; out: Lead };
  importLeads: { in: { rows: LeadInput[]; ownerIds: string[] }; out: ImportResult };
  /** Leaves the import to a background job. Ask importStatus how it went. */
  queueImport: { in: { rows: LeadInput[]; ownerIds: string[] }; out: ImportJob };
  importStatus: { in: { id: string }; out: ImportJob };
  deleteLead: { in: { id: string }; out: { ok: true } };
  logOutcome: { in: OutcomeInput; out: { lead: Lead; call: Call | null } };
  listCalls: { in: { from: string; to: string }; out: Call[] };
  /** Newest first, a page at a time. */
  listCallsPage: { in: { from: string; to: string; cursor?: string | null }; out: { items: Call[]; cursor: string | null } };
  audioUrl: { in: { callId: string; kind: 'recording' | 'voiceNote' }; out: { url: string } };
  locations: { in: { employeeId: string; day: string }; out: LocationPoint[] };
  registerDevice: { in: { model: string; consentVersion: string }; out: { token: string } };
  setDuty: { in: { on: boolean }; out: Employee };
}
export type OpName = keyof Ops;

/** Operations that change something. They carry a retry key, so sending one twice does it once. */
export const WRITE_OPS: ReadonlySet<OpName> = new Set<OpName>([
  'createEmployee', 'updateEmployee', 'saveLead', 'importLeads', 'queueImport', 'deleteLead', 'logOutcome', 'setDuty',
]);

export interface DeviceCall {
  phoneKey: string;
  direction: Direction;
  status: CallStatus;
  startedAt: number;
  durationSec: number;
}

export type DeviceRequest =
  | { action: 'contacts' }
  | {
      action: 'sync';
      calls: DeviceCall[];
      locations: { at: number; lat: number; lng: number; accuracy?: number }[];
      battery?: number;
    }
  | { action: 'uploadUrl'; callId: string; kind: 'recording' | 'voiceNote'; ext: string; size: number }
  | { action: 'uploaded'; callId: string; kind: 'recording' | 'voiceNote'; ext: string };
