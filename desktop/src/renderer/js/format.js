export function formatVersion(versions) {
  if (!versions) return '';
  return `Versão ${versions.app} · scrcpy ${versions.scrcpy} · adb ${versions.adb}`;
}

export function formatSettingsVersions(versions) {
  if (!versions) return '';
  return `App ${versions.app} · scrcpy ${versions.scrcpy} · adb ${versions.adb} · Electron ${versions.electron}`;
}

export function formatEndpoint(host, port) {
  if (!host || !port) return '';
  return `${host}:${port}`;
}

export function displayModel(model) {
  if (!model) return 'Celular';
  return String(model).replace(/_/g, ' ');
}

export function formatDeviceMeta(device) {
  if (!device) return '';
  const parts = [displayModel(device.model)];
  if (device.androidRelease) parts.push(`Android ${device.androidRelease}`);
  if (device.androidSdk) parts.push(`SDK ${device.androidSdk}`);
  return parts.join(' · ');
}

export function formatTime(ts) {
  try {
    const d = new Date(ts);
    return d.toLocaleTimeString('pt-BR', { hour12: false });
  } catch {
    return '';
  }
}

export function formatLogLine(entry) {
  if (!entry) return '';
  const time = formatTime(entry.ts);
  const level = String(entry.level || 'info').toUpperCase();
  const mod = entry.module ? `[${entry.module}] ` : '';
  const data = entry.data ? ` ${entry.data}` : '';
  return `${time} ${level} ${mod}${entry.msg || ''}${data}`;
}

export function audioBadgeText(scrcpy) {
  if (!scrcpy) return '';
  if (scrcpy.audioSource === 'none') return 'Só vídeo';
  if (scrcpy.audioSource === 'playback' && scrcpy.audioDup) return 'Som no celular + PC';
  return 'Áudio do celular';
}
