import { defineAuth } from '@aws-amplify/backend';

/** Email + password. Accounts are created by an admin; public sign-up is off (see backend.ts). */
export const auth = defineAuth({
  loginWith: { email: true },
  userAttributes: { fullname: { required: false, mutable: true } },
  groups: ['ADMIN'],
});
