export function getServerUrls(): { wsUrl: string; httpUrl: string } {
  const configured = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (configured && configured.trim().length > 0) {
    const clean = configured.trim().replace(/\/+$/, '');
    const httpUrl = clean.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:');
    const wsUrl = clean.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:');
    return { wsUrl, httpUrl };
  }
  const { protocol, hostname, port } = window.location;
  const isSecure = protocol === 'https:';
  const targetPort = port === '5173' || port === '4173' || !port ? '2567' : port;
  const wsProto = isSecure ? 'wss:' : 'ws:';
  const httpProto = isSecure ? 'https:' : 'http:';
  return {
    wsUrl: `${wsProto}//${hostname}:${targetPort}`,
    httpUrl: `${httpProto}//${hostname}:${targetPort}`,
  };
}
