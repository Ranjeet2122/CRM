import { confirmResetPassword, confirmSignIn, resetPassword, signIn } from 'aws-amplify/auth';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_NAME } from '../../../shared/config';
import { isConfigured } from '../api/client';
import { useAppDispatch, useAppSelector } from '../app/store';
import { Button, C, Field, FormScreen, Note, T, useAction } from '../components/ui';
import { loadSession, signOut } from '../features/sessionSlice';

type Mode = 'signIn' | 'newPassword' | 'forgot' | 'reset';

export function LoginScreen() {
  const dispatch = useAppDispatch();
  const top = useSafeAreaInsets().top;
  const error = useAppSelector((s) => s.session.error);
  const { busy, run } = useAction();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const username = email.trim().toLowerCase();
  const isNew = mode === 'newPassword' || mode === 'reset';

  const submit = () => run(async () => {
    if (mode === 'signIn') {
      const { nextStep } = await signIn({ username, password });
      if (nextStep.signInStep === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED') { setPassword(''); setMode('newPassword'); return; }
      if (nextStep.signInStep !== 'DONE') throw new Error('Reset your password to continue');
    } else if (mode === 'newPassword') await confirmSignIn({ challengeResponse: password });
    else if (mode === 'forgot') { await resetPassword({ username }); setPassword(''); setMode('reset'); return; }
    else {
      await confirmResetPassword({ username, confirmationCode: code.trim(), newPassword: password });
      await signIn({ username, password });
    }
    await dispatch(loadSession());
  });

  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <View style={{ backgroundColor: C.night, padding: 24, paddingTop: top + 48, gap: 6 }}>
        <T kind="title" color={C.white}>{APP_NAME}</T><T color="#c9c7e6">Your leads and calls, on your phone.</T>
      </View>
      <FormScreen>
        {!isConfigured && <Note tone="warn">This copy of the app isn't connected to a CRM yet. Ask your admin for the latest version.</Note>}
        {error && <><Note>{error}</Note><Button label="Use another account" onPress={() => run(() => dispatch(signOut()).unwrap())} /></>}
        <T kind="big">{{ signIn: 'Sign in', newPassword: 'Choose your password', forgot: 'Reset your password', reset: 'Enter the code' }[mode]}</T>
        {mode !== 'newPassword' && <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />}
        {mode === 'reset' && <Field label="Code from your email" value={code} onChangeText={setCode} keyboardType="number-pad" />}
        {mode !== 'forgot' && <Field label={isNew ? 'New password' : 'Password'} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
          hint={isNew ? 'At least 8 characters, with a capital letter, a number and a symbol.' : undefined} />}
        <Button tone="primary" busy={busy} disabled={!isConfigured} onPress={submit} label={{ signIn: 'Sign in', newPassword: 'Save password', forgot: 'Email me a code', reset: 'Save password' }[mode]} />
        {mode === 'signIn' ? <Button label="Forgot password?" disabled={!isConfigured} onPress={() => setMode('forgot')} /> : mode !== 'newPassword' && <Button label="Back to sign in" onPress={() => setMode('signIn')} />}
      </FormScreen>
    </View>
  );
}
