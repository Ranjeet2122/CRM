/**
 * All CRM rules live here: who may see or change what, and what each action does.
 * The AWS Lambda runs this against DynamoDB; tests and demo mode run it in memory.
 */
import { LOCATION_INTERVAL_MINUTES, LOCATION_RETENTION_DAYS, MAX_AUDIO_BYTES } from './config';
import { isValidPhone, phoneKey } from './phone';
import type { Repo } from './repo';
import { DAY_MS, dayEnd, dayOf, daysBetween, dayStart } from './time';
import {
  CALL_STATUSES, DISPOSITION_LABEL, DISPOSITIONS, ROLES, STAGE_LABEL, STAGES,
  type Activity, type Call, type DeviceRequest, type Employee, type Lead, type LeadInput, type OpName, type Ops,
} from './types';

/** An error whose message is safe to show to the user. */
export class CrmError extends Error {
  constructor(message: string, readonly code: 'FORBIDDEN' | 'NOT_FOUND' | 'INVALID' | 'UNAUTHENTICATED' = 'INVALID') {
    super(message);
    this.name = 'CrmError';
  }
}

export interface Ports {
  repo: Repo;
  now(): Date;
  newId(): string;
  newToken(): string;
  hash(token: string): Promise<string>;
  users: {
    find(id: string): Promise<{ email: string; name?: string }>;
    create(u: { email: string; name: string }): Promise<{ id: string }>;
    setActive(email: string, active: boolean): Promise<void>;
  };
  files: {
    putUrl(key: string, contentType: string, size: number): Promise<string>;
    getUrl(key: string): Promise<string>;
    exists(key: string): Promise<boolean>;
  };
}

export interface Caller {
  id: string;
  /** In the Cognito ADMIN group: gets an admin profile on first sign-in. */
  isBootstrapAdmin: boolean;
}

const AUDIO_TYPES: Record<string, string> = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', amr: 'audio/amr',
  '3gp': 'audio/3gpp', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg',
};
const MAX_RANGE_DAYS = 7;
const MAX_IMPORT = 200;

const text = (v: unknown, max = 200): string | null => {
  if (v == null) return null;
  const s = String(v).trim().slice(0, max);
  return s || null;
};
const oneOf = <T extends string>(list: readonly T[], v: unknown, what: string): T => {
  if (!list.includes(v as T)) throw new CrmError(`Unknown ${what}`);
  return v as T;
};
const isoOrNull = (v: unknown): string | null => {
  if (v == null || v === '') return null;
  const t = Date.parse(String(v));
  if (Number.isNaN(t)) throw new CrmError('That date is not valid');
  return new Date(t).toISOString();
};
const money = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new CrmError('Value must be a positive number');
  return n;
};
const validDay = (d: unknown): string => {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) {
    throw new CrmError('That date is not valid');
  }
  return d;
};
async function inBatches<T>(items: T[], size: number, fn: (t: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

type Handlers = { [K in OpName]: (me: Employee, input: Ops[K]['in']) => Promise<Ops[K]['out']> };

export function createService(p: Ports) {
  const { repo } = p;
  const iso = () => p.now().toISOString();
  const seesAll = (me: Employee) => me.role !== 'EXECUTIVE';
  const requireLead = (me: Employee) => {
    if (!seesAll(me)) throw new CrmError('Only managers and admins can do this', 'FORBIDDEN');
  };
  const requireAdmin = (me: Employee) => {
    if (me.role !== 'ADMIN') throw new CrmError('Only admins can do this', 'FORBIDDEN');
  };

  async function profile(caller: Caller): Promise<Employee> {
    let me = await repo.get('Employee', caller.id);
    if (!me && caller.isBootstrapAdmin) {
      const { email, name } = await p.users.find(caller.id);
      me = {
        id: caller.id, name: name || email.split('@')[0]!, email,
        role: 'ADMIN', active: true, onDuty: false,
      };
      await repo.put('Employee', me);
    }
    if (!me) throw new CrmError('Your account is not set up yet. Ask an admin to add you.', 'FORBIDDEN');
    if (!me.active) throw new CrmError('Your account has been turned off', 'FORBIDDEN');
    return me;
  }

  // Someone else's record answers "not found", so ids can't be probed.
  async function visibleLead(me: Employee, id: string): Promise<Lead> {
    const lead = await repo.get('Lead', String(id));
    if (!lead || (!seesAll(me) && lead.ownerId !== me.id)) throw new CrmError('Lead not found', 'NOT_FOUND');
    return lead;
  }
  async function visibleCall(me: Employee, id: string): Promise<Call> {
    const call = await repo.get('Call', String(id));
    if (!call || (!seesAll(me) && call.ownerId !== me.id)) throw new CrmError('Call not found', 'NOT_FOUND');
    return call;
  }
  async function activeEmployee(id: string): Promise<Employee> {
    const e = await repo.get('Employee', id);
    if (!e?.active) throw new CrmError('Choose an active team member');
    return e;
  }
  const log = (me: Employee, leadId: string, type: Activity['type'], msg: string) =>
    repo.put('Activity', { id: p.newId(), leadId, actorId: me.id, actorName: me.name, type, text: msg, at: iso() });

  function leadFields(input: LeadInput) {
    const name = text(input.name, 120);
    if (!name) throw new CrmError('Enter a name');
    if (!isValidPhone(String(input.phone ?? ''))) throw new CrmError('Enter a phone number with at least 10 digits');
    return {
      name, phone: String(input.phone).trim(), phoneKey: phoneKey(String(input.phone)),
      email: text(input.email), city: text(input.city, 80), source: text(input.source, 80),
      requirement: text(input.requirement, 2000), value: money(input.value),
      nextFollowUpAt: isoOrNull(input.nextFollowUpAt),
    };
  }

  const handlers: Handlers = {
    me: async (me) => me,

    async listEmployees(me) {
      if (!seesAll(me)) return [me];
      return (await repo.scan('Employee')).items.sort((a, b) => a.name.localeCompare(b.name));
    },

    async createEmployee(me, input) {
      requireAdmin(me);
      const name = text(input.name, 120);
      const email = text(input.email)?.toLowerCase();
      if (!name) throw new CrmError('Enter a name');
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new CrmError('Enter a valid email address');
      const role = oneOf(ROLES, input.role, 'role');
      const { id } = await p.users.create({ email, name });
      const row: Employee = { id, name, email, phone: text(input.phone, 20), role, active: true, onDuty: false };
      await repo.put('Employee', row);
      return row;
    },

    async updateEmployee(me, input) {
      requireAdmin(me);
      const target = await repo.get('Employee', input.id);
      if (!target) throw new CrmError('Team member not found', 'NOT_FOUND');
      if (target.id === me.id && (input.active === false || (input.role && input.role !== 'ADMIN'))) {
        throw new CrmError('You cannot remove your own admin access');
      }
      const patch: Partial<Employee> = {};
      if (input.name !== undefined) patch.name = text(input.name, 120) ?? target.name;
      if (input.phone !== undefined) patch.phone = text(input.phone, 20);
      if (input.role !== undefined) patch.role = oneOf(ROLES, input.role, 'role');
      if (input.active !== undefined && input.active !== target.active) {
        await p.users.setActive(target.email, input.active);
        patch.active = input.active;
        if (!input.active) {
          patch.onDuty = false;
          patch.dutyEndedAt = iso();
          for (const d of await repo.query('devicesByEmployee', target.id)) await repo.update('Device', d.id, { revoked: true });
        }
      }
      return repo.update('Employee', target.id, patch);
    },

    async listLeads(me, input) {
      if (!seesAll(me)) return { items: await repo.query('leadsByOwner', me.id), cursor: null };
      return repo.scan('Lead', input?.cursor, 1000);
    },

    async getLead(me, { id }) {
      const lead = await visibleLead(me, id);
      const [calls, activities] = await Promise.all([
        repo.query('callsByLead', lead.id), repo.query('activitiesByLead', lead.id),
      ]);
      // After a reassignment, an executive still sees only their own calls.
      const mine = seesAll(me) ? calls : calls.filter((c) => c.ownerId === me.id);
      return { lead, calls: mine.reverse(), activities: activities.reverse() };
    },

    async saveLead(me, input) {
      const fields = leadFields(input);
      const dupe = (await repo.query('leadsByPhone', fields.phoneKey)).find((l) => l.id !== input.id);
      if (dupe) {
        const visible = seesAll(me) || dupe.ownerId === me.id;
        throw new CrmError(visible ? `${dupe.name} already has this phone number` : 'This number already belongs to another lead');
      }
      if (!input.id) {
        const ownerId = seesAll(me) && input.ownerId ? (await activeEmployee(input.ownerId)).id : me.id;
        const lead: Lead = {
          ...fields, id: p.newId(), ownerId, createdAt: iso(), updatedAt: iso(),
          stage: input.stage ? oneOf(STAGES, input.stage, 'stage') : 'NEW',
        };
        await repo.put('Lead', lead);
        await log(me, lead.id, 'CREATED', 'Lead added');
        return lead;
      }
      const old = await visibleLead(me, input.id);
      const patch: Partial<Lead> = { ...fields, updatedAt: iso() };
      if (input.stage && input.stage !== old.stage) {
        patch.stage = oneOf(STAGES, input.stage, 'stage');
        await log(me, old.id, 'STAGE', `${STAGE_LABEL[old.stage]} → ${STAGE_LABEL[patch.stage]}`);
      }
      if (input.ownerId && input.ownerId !== old.ownerId) {
        requireLead(me);
        const owner = await activeEmployee(input.ownerId);
        patch.ownerId = owner.id;
        await log(me, old.id, 'ASSIGNED', `Assigned to ${owner.name}`);
      }
      if (fields.phoneKey !== old.phoneKey) await log(me, old.id, 'UPDATED', `Phone changed from ${old.phone} to ${fields.phone}`);
      return repo.update('Lead', old.id, patch);
    },

    async importLeads(me, { rows, ownerIds }) {
      requireLead(me);
      if (!Array.isArray(rows) || rows.length > MAX_IMPORT) throw new CrmError(`Import up to ${MAX_IMPORT} leads at a time`);
      if (!ownerIds?.length) throw new CrmError('Choose who should get these leads');
      const owners = await Promise.all(ownerIds.map(activeEmployee));
      const result = { created: 0, duplicates: 0, invalid: 0 };
      const seen = new Set<string>();
      const valid: ReturnType<typeof leadFields>[] = [];
      for (const row of rows) {
        try {
          const f = leadFields(row);
          if (seen.has(f.phoneKey)) result.duplicates++;
          else { seen.add(f.phoneKey); valid.push(f); }
        } catch { result.invalid++; }
      }
      let turn = 0;
      await inBatches(valid, 20, async (f) => {
        if ((await repo.query('leadsByPhone', f.phoneKey)).length) { result.duplicates++; return; }
        const owner = owners[turn++ % owners.length]!;
        const id = p.newId();
        await repo.put('Lead', { ...f, id, stage: 'NEW', ownerId: owner.id, createdAt: iso(), updatedAt: iso() });
        await log(me, id, 'CREATED', `Imported and assigned to ${owner.name}`);
        result.created++;
      });
      return result;
    },

    async deleteLead(me, { id }) {
      requireAdmin(me);
      await visibleLead(me, id);
      await repo.remove('Lead', id);
      return { ok: true };
    },

    async logOutcome(me, input) {
      const lead = await visibleLead(me, input.leadId);
      const note = text(input.note, 4000);
      const disposition = input.disposition ? oneOf(DISPOSITIONS, input.disposition, 'outcome') : null;
      const stage = input.stage ? oneOf(STAGES, input.stage, 'stage') : null;
      const followUp = input.nextFollowUpAt === undefined ? undefined : isoOrNull(input.nextFollowUpAt);
      let call: Call | null = null;
      if (input.callId) {
        call = await visibleCall(me, input.callId);
        if (call.leadId !== lead.id) throw new CrmError('That call belongs to a different lead');
        call = await repo.update('Call', call.id, { disposition: disposition ?? undefined, note: note ?? undefined });
      }
      const said = [disposition && DISPOSITION_LABEL[disposition], note].filter(Boolean).join(': ');
      if (said) await log(me, lead.id, disposition ? 'OUTCOME' : 'NOTE', said);
      if (stage && stage !== lead.stage) {
        await log(me, lead.id, 'STAGE', `${STAGE_LABEL[lead.stage]} → ${STAGE_LABEL[stage]}`);
      }
      const updated = await repo.update('Lead', lead.id, {
        stage: stage ?? undefined, nextFollowUpAt: followUp, updatedAt: iso(),
      });
      return { lead: updated, call };
    },

    async listCalls(me, input) {
      const from = validDay(input.from);
      const to = validDay(input.to);
      const start = Date.parse(from);
      if (to < from || Date.parse(to) - start >= MAX_RANGE_DAYS * DAY_MS) {
        throw new CrmError(`Ask for up to ${MAX_RANGE_DAYS} days at a time`);
      }
      const rows = seesAll(me)
        ? (await Promise.all(daysBetween(from, to).map((d) => repo.query('callsByDay', d)))).flat()
        : await repo.query('callsByOwner', me.id, [dayStart(from), dayEnd(to)]);
      return rows.reverse();
    },

    async audioUrl(me, { callId, kind }) {
      const call = await visibleCall(me, callId);
      const key = kind === 'voiceNote' ? call.voiceNoteKey : call.recordingKey;
      if (!key) throw new CrmError('There is no audio for this call', 'NOT_FOUND');
      return { url: await p.files.getUrl(key) };
    },

    async locations(me, { employeeId, day }) {
      if (!seesAll(me) && employeeId !== me.id) throw new CrmError('Team member not found', 'NOT_FOUND');
      validDay(day);
      return repo.query('locationsByEmployee', employeeId, [dayStart(day), dayEnd(day)]);
    },

    async registerDevice(me, input) {
      const consentVersion = text(input.consentVersion, 20);
      if (!consentVersion) throw new CrmError('Consent is required before tracking can start');
      // One phone per person: a new phone replaces the old one.
      for (const d of await repo.query('devicesByEmployee', me.id)) {
        if (!d.revoked) await repo.update('Device', d.id, { revoked: true });
      }
      const token = p.newToken();
      const model = text(input.model, 80) ?? 'Android phone';
      await repo.put('Device', { id: await p.hash(token), employeeId: me.id, model, registeredAt: iso(), revoked: false });
      await repo.update('Employee', me.id, { deviceModel: model, consentAt: iso(), consentVersion });
      return { token };
    },

    async setDuty(me, { on }) {
      if (on === me.onDuty) return me;
      if (on && !me.consentAt) throw new CrmError('Accept tracking on your phone first');
      return repo.update('Employee', me.id, on ? { onDuty: true, dutyStartedAt: iso() } : { onDuty: false, dutyEndedAt: iso() });
    },
  };

  async function run<K extends OpName>(op: K, input: Ops[K]['in'], caller: Caller): Promise<Ops[K]['out']> {
    if (!Object.hasOwn(handlers, op)) throw new CrmError('Unknown operation');
    return handlers[op](await profile(caller), (input ?? {}) as Ops[K]['in']);
  }

  /** Requests from the background service on an executive's phone. */
  async function device(token: string, req: DeviceRequest): Promise<unknown> {
    const dev = token ? await repo.get('Device', await p.hash(token)) : null;
    const me = dev && !dev.revoked ? await repo.get('Employee', dev.employeeId) : null;
    if (!me?.active) throw new CrmError('This phone is signed out', 'UNAUTHENTICATED');

    const ownCall = async (id: string) => {
      const call = await repo.get('Call', String(id));
      if (!call || call.ownerId !== me.id) throw new CrmError('Call not found', 'NOT_FOUND');
      return call;
    };
    // The key is always built here, so a phone can only write to its own calls.
    const audioKey = (callId: string, kind: string, ext: string) => {
      if (!Object.hasOwn(AUDIO_TYPES, ext)) throw new CrmError('That audio format is not supported');
      return `${kind === 'voiceNote' ? 'voice-notes' : 'recordings'}/${me.id}/${callId}.${ext}`;
    };

    switch (req.action) {
      case 'contacts': {
        const leads = await repo.query('leadsByOwner', me.id);
        return {
          locationIntervalMinutes: LOCATION_INTERVAL_MINUTES,
          contacts: leads.map((l) => ({ leadId: l.id, name: l.name, phoneKey: l.phoneKey })),
        };
      }
      case 'sync': {
        const now = p.now().getTime();
        const results: { startedAt: number; phoneKey: string; callId: string | null; hasRecording: boolean }[] = [];
        await inBatches((req.calls ?? []).slice(0, 200), 10, async (c) => {
          const at = Number(c.startedAt);
          const key = phoneKey(String(c.phoneKey));
          const lead = (await repo.query('leadsByPhone', key)).find((l) => l.ownerId === me.id);
          const ok = lead && Number.isFinite(at) && at > 0 && at < now + 10 * 60_000 && CALL_STATUSES.includes(c.status);
          if (!ok) { results.push({ startedAt: at, phoneKey: key, callId: null, hasRecording: false }); return; }
          const startedAt = new Date(at).toISOString();
          const id = `${me.id}_${at}_${key}`; // the same call sent twice is stored once
          const connected = c.status === 'CONNECTED';
          const isNew = await repo.create('Call', {
            id, leadId: lead.id, leadName: lead.name, phone: lead.phone, ownerId: me.id,
            direction: c.direction === 'INCOMING' ? 'INCOMING' : 'OUTGOING', status: c.status, startedAt,
            day: dayOf(at), durationSec: connected ? Math.max(0, Math.round(Number(c.durationSec) || 0)) : 0,
          });
          if (isNew && (!lead.lastContactedAt || lead.lastContactedAt < startedAt)) {
            await repo.update('Lead', lead.id, {
              lastContactedAt: startedAt, updatedAt: iso(),
              stage: connected && lead.stage === 'NEW' ? 'CONTACTED' : undefined,
            });
          }
          const stored = isNew ? null : await repo.get('Call', id);
          results.push({ startedAt: at, phoneKey: key, callId: id, hasRecording: !!stored?.recordingKey });
        });

        // Location counts only between "Start day" and "End day".
        const from = me.dutyStartedAt ? Date.parse(me.dutyStartedAt) : Infinity;
        const to = me.onDuty ? now + 60_000 : me.dutyEndedAt ? Date.parse(me.dutyEndedAt) : -Infinity;
        const points = (req.locations ?? []).slice(0, 500).filter((l) =>
          l.at >= from && l.at <= to && Math.abs(l.lat) <= 90 && Math.abs(l.lng) <= 180);
        await inBatches(points, 20, (l) => repo.put('LocationPoint', {
          id: `${me.id}_${l.at}`, employeeId: me.id, at: new Date(l.at).toISOString(), lat: l.lat, lng: l.lng,
          accuracy: l.accuracy ?? null, expiresAt: Math.floor(l.at / 1000) + LOCATION_RETENTION_DAYS * 86_400,
        }));
        const last = points.reduce<(typeof points)[number] | null>((a, b) => (!a || b.at > a.at ? b : a), null);
        const newer = last && (!me.lastLocationAt || Date.parse(me.lastLocationAt) < last.at);
        await repo.update('Employee', me.id, {
          lastSyncAt: iso(), battery: Number.isFinite(req.battery) ? req.battery : undefined,
          ...(newer ? { lastLat: last.lat, lastLng: last.lng, lastLocationAt: new Date(last.at).toISOString() } : {}),
        });
        return { calls: results, onDuty: me.onDuty };
      }
      case 'uploadUrl': {
        const call = await ownCall(req.callId);
        const key = audioKey(call.id, req.kind, req.ext);
        const size = Number(req.size);
        if (!(size > 0 && size <= MAX_AUDIO_BYTES)) throw new CrmError('The audio file is empty or too large');
        const contentType = AUDIO_TYPES[req.ext]!;
        return { url: await p.files.putUrl(key, contentType, size), contentType };
      }
      case 'uploaded': {
        const call = await ownCall(req.callId);
        const key = audioKey(call.id, req.kind, req.ext);
        if (!(await p.files.exists(key))) throw new CrmError('The upload did not finish');
        await repo.update('Call', call.id, req.kind === 'voiceNote' ? { voiceNoteKey: key } : { recordingKey: key });
        return { ok: true };
      }
      default:
        throw new CrmError('Unknown action');
    }
  }

  return { run, device };
}
export type Service = ReturnType<typeof createService>;
