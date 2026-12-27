import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Call } from '../../../shared/types';

export type RootStack = {
  Tabs: undefined;
  Lead: { id: string };
  LeadForm: { id?: string };
  Outcome: { leadId: string; call?: Call };
};
export type ScreenProps<K extends keyof RootStack> = NativeStackScreenProps<RootStack, K>;

declare global {
  namespace ReactNavigation { interface RootParamList extends RootStack {} }
}
