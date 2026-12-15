export function formatVersion(versions) {
  if (!versions) return '';
  return `Versão ${versions.app} · scrcpy ${versions.scrcpy} · adb ${versions.adb}`;
}

export function formatEndpoint(host, port) {
  if (!host || !port) return '';
  return `${host}:${port}`;
}
