import { useState } from 'react';
import type { ScreenProps } from '../app/navigation';
import { useAppDispatch, useAppSelector } from '../app/store';
import { Button, Field, FormScreen, useAction } from '../components/ui';
import { saveLead } from '../features/workSlice';

export function LeadFormScreen({ route, navigation }: ScreenProps<'LeadForm'>) {
  const { id } = route.params;
  const dispatch = useAppDispatch();
  const lead = useAppSelector((s) => s.work.leads.find((l) => l.id === id));
  const { busy, run } = useAction();
  const [f, setF] = useState({
    name: lead?.name ?? '', phone: lead?.phone ?? '', email: lead?.email ?? '', city: lead?.city ?? '', source: lead?.source ?? '',
    requirement: lead?.requirement ?? '', value: lead?.value?.toString() ?? '',
  });
  const bind = (k: keyof typeof f) => ({ value: f[k], onChangeText: (v: string) => setF({ ...f, [k]: v }) });
  const save = () => run(async () => {
    const saved = await dispatch(saveLead({ ...f, id, value: f.value ? Number(f.value) : null, nextFollowUpAt: lead?.nextFollowUpAt })).unwrap();
    if (id) navigation.goBack(); else navigation.replace('Lead', { id: saved.id });
  });
  return (
    <FormScreen>
      <Field label="Name" {...bind('name')} maxLength={120} />
      <Field label="Phone" {...bind('phone')} keyboardType="phone-pad" />
      <Field label="Looking for" {...bind('requirement')} multiline />
      <Field label="Area or city" {...bind('city')} />
      <Field label="Source" {...bind('source')} placeholder="Instagram, referral, walk-in" />
      <Field label="Expected value (₹)" {...bind('value')} keyboardType="numeric" />
      <Field label="Email" {...bind('email')} keyboardType="email-address" autoCapitalize="none" />
      <Button tone="primary" label={id ? 'Save lead' : 'Add lead'} busy={busy} onPress={save} />
    </FormScreen>
  );
}
