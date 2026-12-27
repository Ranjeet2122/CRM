import { a, defineData, type ClientSchema } from '@aws-amplify/backend';
import { crmApi } from '../functions/crm-api/resource';

/**
 * Tables are closed to browsers and phones. Every read and write goes through `rpc`,
 * where shared/service.ts checks the caller's role. Index names match shared/repo.ts.
 */
const schema = a.schema({
  Employee: a
    .model({
      name: a.string().required(),
      email: a.string().required(),
      phone: a.string(),
      role: a.string().required(),
      active: a.boolean().required(),
      onDuty: a.boolean().required(),
      dutyStartedAt: a.datetime(),
      dutyEndedAt: a.datetime(),
      consentAt: a.datetime(),
      consentVersion: a.string(),
      deviceModel: a.string(),
      lastSyncAt: a.datetime(),
      battery: a.integer(),
      lastLat: a.float(),
      lastLng: a.float(),
      lastLocationAt: a.datetime(),
    })
    .authorization((allow) => [allow.group('ADMIN').to(['read'])]),

  Lead: a
    .model({
      name: a.string().required(),
      phone: a.string().required(),
      phoneKey: a.string().required(),
      email: a.string(),
      city: a.string(),
      source: a.string(),
      requirement: a.string(),
      value: a.float(),
      stage: a.string().required(),
      ownerId: a.string().required(),
      nextFollowUpAt: a.datetime(),
      lastContactedAt: a.datetime(),
      createdAt: a.datetime().required(),
      updatedAt: a.datetime().required(),
    })
    .secondaryIndexes((index) => [
      index('ownerId').sortKeys(['updatedAt']).name('leadsByOwner'),
      index('phoneKey').name('leadsByPhone'),
    ])
    .authorization((allow) => [allow.group('ADMIN').to(['read'])]),

  Call: a
    .model({
      leadId: a.string().required(),
      leadName: a.string().required(),
      phone: a.string().required(),
      ownerId: a.string().required(),
      direction: a.string().required(),
      status: a.string().required(),
      startedAt: a.datetime().required(),
      day: a.string().required(),
      durationSec: a.integer().required(),
      recordingKey: a.string(),
      voiceNoteKey: a.string(),
      disposition: a.string(),
      note: a.string(),
    })
    .secondaryIndexes((index) => [
      index('ownerId').sortKeys(['startedAt']).name('callsByOwner'),
      index('leadId').sortKeys(['startedAt']).name('callsByLead'),
      index('day').sortKeys(['startedAt']).name('callsByDay'),
    ])
    .authorization((allow) => [allow.group('ADMIN').to(['read'])]),

  Activity: a
    .model({
      leadId: a.string().required(),
      actorId: a.string().required(),
      actorName: a.string().required(),
      type: a.string().required(),
      text: a.string().required(),
      at: a.datetime().required(),
    })
    .secondaryIndexes((index) => [index('leadId').sortKeys(['at']).name('activitiesByLead')])
    .authorization((allow) => [allow.group('ADMIN').to(['read'])]),

  LocationPoint: a
    .model({
      employeeId: a.string().required(),
      at: a.datetime().required(),
      lat: a.float().required(),
      lng: a.float().required(),
      accuracy: a.float(),
      expiresAt: a.timestamp().required(),
    })
    .secondaryIndexes((index) => [index('employeeId').sortKeys(['at']).name('locationsByEmployee')])
    .authorization((allow) => [allow.group('ADMIN').to(['read'])]),

  Device: a
    .model({
      employeeId: a.string().required(),
      model: a.string().required(),
      registeredAt: a.datetime().required(),
      revoked: a.boolean().required(),
    })
    .secondaryIndexes((index) => [index('employeeId').name('devicesByEmployee')])
    .authorization((allow) => [allow.group('ADMIN').to(['read'])]),

  /** Request counters, retry keys, import jobs and cache versions. Rows delete themselves. */
  System: a
    .model({
      body: a.string(),
      count: a.integer(),
      expiresAt: a.timestamp().required(),
    })
    .authorization((allow) => [allow.group('ADMIN').to(['read'])]),

  rpc: a
    .mutation()
    .arguments({ op: a.string().required(), input: a.json(), key: a.string() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(crmApi)),
});

export type Schema = ClientSchema<typeof schema>;
export const data = defineData({ schema, authorizationModes: { defaultAuthorizationMode: 'userPool' } });
