import { PermissionsAndroid, Platform, type Permission } from 'react-native';

const P = PermissionsAndroid.PERMISSIONS;
export const PERMISSIONS: { label: string; id: Permission }[] = [
  { label: 'Call history', id: P.READ_CALL_LOG },
  { label: 'Make calls', id: P.CALL_PHONE },
  { label: 'Location', id: P.ACCESS_FINE_LOCATION },
  { label: 'Microphone', id: P.RECORD_AUDIO },
  ...(Number(Platform.Version) >= 33 ? [{ label: 'Notifications', id: P.POST_NOTIFICATIONS }] : []),
];

export const requestPermissions = () =>
  PermissionsAndroid.requestMultiple([...PERMISSIONS.map((p) => p.id), P.ACCESS_COARSE_LOCATION]);

export const checkPermissions = () =>
  Promise.all(PERMISSIONS.map(async (p) => ({ ...p, granted: await PermissionsAndroid.check(p.id) })));
