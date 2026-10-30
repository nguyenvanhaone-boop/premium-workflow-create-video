import {describe, expect, it} from 'vitest';
import {n8nEditorUrl} from './ui-n8n.mjs';

describe('n8nEditorUrl', () => {
  it('falls back to the local port when no public URL is set', () => {
    expect(n8nEditorUrl(5689, {})).toBe('http://127.0.0.1:5689');
  });

  it('uses N8N_PUBLIC_URL when the server sets one', () => {
    expect(n8nEditorUrl(5689, {N8N_PUBLIC_URL: 'https://n8n.example.com'})).toBe('https://n8n.example.com');
  });

  it('drops a trailing slash from the public URL', () => {
    expect(n8nEditorUrl(5689, {N8N_PUBLIC_URL: 'https://n8n.example.com/'})).toBe('https://n8n.example.com');
  });

  it('treats an empty public URL as unset', () => {
    expect(n8nEditorUrl(5689, {N8N_PUBLIC_URL: ''})).toBe('http://127.0.0.1:5689');
  });

  it('follows the configured port', () => {
    expect(n8nEditorUrl(5690, {})).toBe('http://127.0.0.1:5690');
  });
});
