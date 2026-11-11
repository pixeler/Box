/**
 * Local MCP server (Streamable HTTP, JSON-RPC 2.0). It lives in the main
 * process because the renderer is sandboxed, and it refuses to answer without
 * the per-install bearer token: a foreign page can reach 127.0.0.1, but it
 * cannot read the token out of the app.
 */
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_PORT = 7331;
const PORT_ATTEMPTS = 10;
const MAX_BODY = 1024 * 1024;
const TOOL_TIMEOUT_MS = 60000;

const readConfig = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch {
    return {};
  }
};

const writeConfig = (file, value) => {
  try {
    fs.writeFileSync(file, JSON.stringify(value, null, 2));
  } catch (error) {
    console.warn('Could not persist MCP settings:', error);
  }
};

const newToken = () => crypto.randomBytes(24).toString('hex');

function startMcpServer({ userDataPath, callTool }) {
  const tokenFile = path.join(userDataPath, 'mcp-token');
  const configFile = path.join(userDataPath, 'mcp.json');
  const config = { enabled: false, port: DEFAULT_PORT, ...readConfig(configFile) };

  let token = '';
  try {
    token = fs.readFileSync(tokenFile, 'utf8').trim();
  } catch {
    token = '';
  }
  if (!token) {
    token = newToken();
    try {
      fs.writeFileSync(tokenFile, token, { mode: 0o600 });
    } catch (error) {
      console.warn('Could not persist the MCP token:', error);
    }
  }

  let tools = [];
  let server = null;
  let port = null;
  let lastError = null;

  const status = () => ({
    available: true,
    enabled: Boolean(config.enabled),
    running: Boolean(server),
    port,
    url: port ? `http://127.0.0.1:${port}/mcp` : null,
    token,
    error: lastError,
  });

  const rpcError = (code, message) => ({ code, message });

  async function dispatchMessage(message) {
    const method = typeof message?.method === 'string' ? message.method : '';
    const params = message?.params && typeof message.params === 'object' ? message.params : {};

    if (method === 'initialize') {
      return {
        protocolVersion: typeof params.protocolVersion === 'string' ? params.protocolVersion : '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'box', version: '0.3.0' },
        instructions:
          'Box is a local notes, tasks and projects app. Use the tools to read and change the user data. Dates are Jalali (YYYY/MM/DD).',
      };
    }
    if (method === 'ping') return {};
    if (method === 'tools/list') return { tools };
    if (method === 'tools/call') {
      const name = String(params.name || '');
      if (!tools.some((tool) => tool.name === name)) {
        throw rpcError(-32602, `Unknown tool: ${name}`);
      }
      const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      const outcome = await Promise.race([
        callTool(name, args),
        new Promise((resolve) =>
          setTimeout(() => resolve({ ok: false, error: 'The app did not answer in time.' }), TOOL_TIMEOUT_MS)
        ),
      ]);
      const failed = outcome && outcome.ok === false;
      return {
        content: [{ type: 'text', text: JSON.stringify(outcome ?? { ok: false, error: 'empty result' }) }],
        ...(failed ? { isError: true } : {}),
      };
    }
    throw rpcError(-32601, `Method not found: ${method}`);
  }

  async function answerBody(rawBody) {
    let parsed;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return { httpStatus: 400, body: { jsonrpc: '2.0', id: null, error: rpcError(-32700, 'Parse error') } };
    }

    const isBatch = Array.isArray(parsed);
    const messages = isBatch ? parsed : [parsed];
    const answered = [];

    for (const message of messages) {
      const isNotification = message && message.id === undefined;
      try {
        const result = await dispatchMessage(message);
        if (!isNotification) answered.push({ jsonrpc: '2.0', id: message.id ?? null, result });
      } catch (error) {
        if (!isNotification) {
          answered.push({
            jsonrpc: '2.0',
            id: message?.id ?? null,
            error: {
              code: typeof error?.code === 'number' ? error.code : -32603,
              message: String(error?.message || error),
            },
          });
        }
      }
    }

    if (!answered.length) return { httpStatus: 202, body: null };
    return { httpStatus: 200, body: isBatch ? answered : answered[0] };
  }

  const handleRequest = (req, res) => {
    const sendJson = (statusCode, payload, extraHeaders = {}) => {
      const body = payload === null ? '' : JSON.stringify(payload);
      res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...(payload === null ? {} : { 'Content-Length': Buffer.byteLength(body) }),
        ...extraHeaders,
      });
      res.end(body);
    };

    const url = (() => {
      try {
        return new URL(req.url || '/', 'http://127.0.0.1');
      } catch {
        return null;
      }
    })();

    if (!url) return sendJson(400, { error: 'bad request' });

    if (url.pathname === '/health') {
      return sendJson(200, { ok: true, app: 'box', mcp: true });
    }

    if (url.pathname !== '/mcp') return sendJson(404, { error: 'not found' });

    if (req.method === 'GET') {
      return sendJson(
        405,
        { jsonrpc: '2.0', id: null, error: rpcError(-32000, 'This server answers POSTed JSON-RPC only.') },
        { Allow: 'POST, DELETE' }
      );
    }

    if (req.method === 'DELETE') {
      res.writeHead(204);
      return res.end();
    }

    if (req.method !== 'POST') {
      return sendJson(405, { jsonrpc: '2.0', id: null, error: rpcError(-32000, 'Method not allowed') }, {
        Allow: 'POST, DELETE',
      });
    }

    const header = String(req.headers['authorization'] || '');
    const provided = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const expected = token;
    const sameLength = provided.length === expected.length;
    const authorized =
      sameLength &&
      crypto.timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expected, 'utf8'));
    if (!authorized) {
      return sendJson(401, { jsonrpc: '2.0', id: null, error: rpcError(-32001, 'Invalid MCP token') });
    }

    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', async () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return sendJson(400, { jsonrpc: '2.0', id: null, error: rpcError(-32700, 'Empty body') });
      const { httpStatus, body } = await answerBody(raw);
      sendJson(httpStatus, body);
    });
  };

  const listenOnce = (candidate) =>
    new Promise((resolve, reject) => {
      const candidateServer = http.createServer(handleRequest);
      candidateServer.once('error', (error) => reject(error));
      candidateServer.listen(candidate, '127.0.0.1', () => {
        candidateServer.removeAllListeners('error');
        candidateServer.on('error', (error) => {
          lastError = String(error?.message || error);
        });
        resolve({ server: candidateServer, port: candidate });
      });
    });

  async function start() {
    if (server) return status();
    lastError = null;
    for (let offset = 0; offset < PORT_ATTEMPTS; offset += 1) {
      const candidate = Number(config.port || DEFAULT_PORT) + offset;
      try {
        const started = await listenOnce(candidate);
        server = started.server;
        port = started.port;
        return status();
      } catch (error) {
        if (error && error.code !== 'EADDRINUSE') {
          lastError = String(error?.message || error);
          break;
        }
      }
    }
    if (!lastError) lastError = 'No free port for the MCP server.';
    return status();
  }

  async function stop() {
    if (!server) return status();
    await new Promise((resolve) => server.close(() => resolve()));
    server = null;
    port = null;
    return status();
  }

  async function setEnabled(enabled) {
    config.enabled = Boolean(enabled);
    writeConfig(configFile, { enabled: config.enabled, port: config.port });
    if (config.enabled) await start();
    else await stop();
    return status();
  }

  function rotateToken() {
    token = newToken();
    try {
      fs.writeFileSync(tokenFile, token, { mode: 0o600 });
    } catch (error) {
      console.warn('Could not persist the MCP token:', error);
    }
    return status();
  }

  function setTools(next) {
    tools = Array.isArray(next)
      ? next.filter(
          (tool) =>
            tool && typeof tool.name === 'string' && typeof tool.description === 'string' && tool.inputSchema
        )
      : [];
  }

  function dispose() {
    if (server) {
      try {
        server.close();
      } catch {
        /* already closed */
      }
      server = null;
    }
  }

  return {
    status,
    start,
    stop,
    setEnabled,
    rotateToken,
    setTools,
    dispose,
    isEnabled: () => Boolean(config.enabled),
  };
}

module.exports = { startMcpServer };
