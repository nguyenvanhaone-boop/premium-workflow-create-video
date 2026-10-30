/**
 * Where the browser opens the n8n editor: N8N_PUBLIC_URL when the server sets one, otherwise the
 * local port (reached through an SSH tunnel on the production server). No trailing slash.
 */
export function n8nEditorUrl(n8nPort, env = process.env) {
  return (env.N8N_PUBLIC_URL || `http://127.0.0.1:${n8nPort}`).replace(/\/+$/, '');
}
