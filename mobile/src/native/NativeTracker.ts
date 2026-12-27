import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  configure(syncUrl: string, token: string): Promise<void>;
  status(): Promise<{
    connected: boolean;
    onDuty: boolean;
    folder: string | null;
    lastSyncAt: number;
    lastError: string | null;
    pending: number;
    model: string;
  }>;
  setDuty(on: boolean): Promise<void>;
  /** Opens Android's folder picker. Resolves to null if the person backs out. */
  chooseFolder(): Promise<string | null>;
  syncNow(): Promise<boolean>;
  call(phone: string): Promise<void>;
  startNote(): Promise<void>;
  /** Pass null to throw the recording away. */
  stopNote(callId: string | null): Promise<void>;
  signOut(): Promise<void>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('Tracker');
