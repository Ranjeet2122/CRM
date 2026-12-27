import { defineStorage } from '@aws-amplify/backend';

/** Private bucket. Nobody reads it directly: the API hands out short-lived links after checking access. */
export const storage = defineStorage({ name: 'callAudio' });
