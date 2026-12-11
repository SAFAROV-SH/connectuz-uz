#!/usr/bin/env node
// MCP server (stdio, JSON-RPC 2.0, qator-qator) — Claude shu orqali lib/tools.js
// vositalarini chaqiradi. Har bir vazifa uchun claude bu jarayonni o'zi ishga tushiradi.
const readline = require('readline');
const { TOOLS, callTool } = require('./tools');

// Agentga ruxsat etilgan vositalar (agents.json → tools); bo'sh bo'lsa — hammasi
const ALLOWED = (process.env.AN_TOOLS || '').split(',').filter(Boolean);
const visible = () => TOOLS.filter((t) => !ALLOWED.length || ALLOWED.includes(t.name));

const send = (msg) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');

async function handle(req) {
  const { id, method, params } = req;
  if (id === undefined) return; // notification (masalan notifications/initialized)
  try {
    if (method === 'initialize') {
      return send({ id, result: {
        protocolVersion: params?.protocolVersion || '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'connect-analytics', version: '1.0.0' },
      } });
    }
    if (method === 'ping') return send({ id, result: {} });
    if (method === 'tools/list') {
      return send({ id, result: { tools: visible().map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
    }
    if (method === 'tools/call') {
      try {
        if (!visible().some((t) => t.name === params.name)) throw new Error('Bu vosita shu agentga berilmagan');
        const r = await callTool(params.name, params.arguments);
        const content = typeof r === 'string' ? [{ type: 'text', text: r }]
          : [...r.images.map((i) => ({ type: 'image', data: i.data, mimeType: i.mime || 'image/jpeg' })), { type: 'text', text: r.text }];
        return send({ id, result: { content } });
      } catch (e) {
        return send({ id, result: { content: [{ type: 'text', text: `XATO: ${e.message}` }], isError: true } });
      }
    }
    send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (e) {
    send({ id, error: { code: -32603, message: e.message } });
  }
}

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return;
  let req;
  try { req = JSON.parse(line); } catch { return; }
  handle(req);
}).on('close', () => process.exit(0));
