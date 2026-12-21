import fastifyCors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import * as fs from 'fs';

import { agentCreatedMessage } from './agentMessages.js';
import { nicknameOf, roleOf } from './agentRoles.js';
import type { AgentRuntime } from './agentRuntime.js';
import type { AgentStateStore } from './agentStateStore.js';
import { CHAT_UPLOAD_MAX_BYTES, readUpload, saveUpload } from './chatUploads.js';
import { accountOfConfigDir, usageKey } from './claudeAccounts.js';
import type {
  AssetCache,
  ReloadAssetsSideEffect,
  SetHooksEnabledSideEffect,
} from './clientMessageHandler.js';
import { handleClientMessage } from './clientMessageHandler.js';
import {
  HOOK_API_PREFIX,
  MAX_HOOK_BODY_SIZE,
  USAGE_API_PREFIX,
  WS_CLOSE_FORBIDDEN_ORIGIN,
  WS_CLOSE_UNAUTHORIZED,
} from './constants.js';
import { applyReportedContext } from './contextUsage.js';
import { hookProviderById } from './providers/index.js';
import { isRecord } from './serverConfig.js';
import { registerTerminalRoutes } from './terminal/terminalRoutes.js';
import type { TerminalSessions } from './terminal/terminalSessions.js';
import { getHookProvider } from './transcriptParser.js';
import type { AgentState } from './types.js';
import {
  PRIVILEGED_BROADCAST_TYPES,
  recordUsageReport,
  usageLimitsMessage,
} from './usageLimits.js';
import { viewableDir, viewableFile } from './viewableFile.js';
import {
  bearerTokenValid,
  isAllowedWebSocketOrigin,
  normalizeHostname,
  privilegedHostnames,
  redactTokenQuery,
  standaloneHandshakeVerdict,
  standaloneTokenValid,
} from './wsAuth.js';
import { youtubeCallback, youtubeLoginUrl } from './youtube.js';

/** Options for creating the HTTP + WebSocket server. */
export interface HttpServerOptions {
  /** true = VS Code embedded mode (ephemeral port, no static, quiet logging) */
  embedded: boolean;
  /** Host to bind to. Default: '127.0.0.1' */
  host?: string;
  /** Port to listen on. Default: 0 (auto-assign) */
  port?: number;
  /** Bearer auth token for hook and WebSocket endpoints */
  token: string;
  /** AgentStateStore for WebSocket broadcast piping */
  store: AgentStateStore;
  /** Shared agent lifecycle core (for toggle side effects + standalone restore). Optional in embedded mode. */
  runtime?: AgentRuntime;
  /** Path to SPA dist directory for static serving (standalone only) */
  staticDir?: string;
  /** Cached assets loaded at startup (standalone only) */
  assetCache?: AssetCache;
  /** Callback when a hook event is received */
  onHookEvent?: (providerId: string, event: Record<string, unknown>) => void;
  /** Invoked when setHooksEnabled is toggled via WebSocket. Standalone installs/uninstalls hooks here. */
  onSetHooksEnabled?: SetHooksEnabledSideEffect;
  /** Invoked when an external asset directory is added/removed. Standalone reloads + re-broadcasts assets here. */
  onReloadAssets?: ReloadAssetsSideEffect;
  /** PTY terminals for standalone-launched agents. Absent = terminal feature off
   *  (VS Code embedded mode, where the editor owns terminals). */
  ptyManager?: TerminalSessions;
  /** The package root holding dist/hooks/ (standalone), from which the Usage
   *  Bars toggle installs the status line bridge script. */
  packageRoot?: string;
  /** Extra Host names (beyond loopback and a specific bind address) a
   *  privileged standalone handshake may arrive under -- e.g. a reverse proxy's
   *  public name. See wsAuth.privilegedHostnames. */
  allowedHosts?: readonly string[];
}

/** Result of createHttpServer(). */
export interface HttpServerHandle {
  app: FastifyInstance;
  port: number;
}

const startTime = Date.now();

/**
 * Create a Fastify server with hook endpoint, health check, and WebSocket support.
 *
 * All Fastify-specific code lives in this file. The rest of the server layer is
 * framework-agnostic. If Fastify is ever replaced, only this file changes.
 */
export async function createHttpServer(options: HttpServerOptions): Promise<HttpServerHandle> {
  const app = Fastify({
    // Standalone logs every request. The privilege token rides `/ws?token=`
    // and `/terminal/:id?token=` handshakes, so the url is redacted before it
    // is written -- otherwise every (re)connect would put the secret in stdout
    // and any log file (see wsAuth.redactTokenQuery).
    logger: options.embedded ? false : { serializers: { req: serializeRequestForLog } },
    bodyLimit: MAX_HOOK_BODY_SIZE,
  });

  await app.register(fastifyCors, { origin: true });
  await app.register(fastifyWebsocket);

  // Static SPA serving (standalone mode only)
  if (!options.embedded && options.staticDir) {
    await app.register(fastifyStatic, {
      root: options.staticDir,
      prefix: '/',
    });
    // HTML5 history fallback: serve index.html for unmatched routes
    app.setNotFoundHandler((_req, reply) => {
      reply.sendFile('index.html');
    });
  }

  // ── Routes ──────────────────────────────────────────────────

  const host = options.host ?? '127.0.0.1';
  const allowedHostnames = privilegedHostnames(host, options.allowedHosts ?? []);

  registerHealthRoute(app);
  registerHookRoute(app, options);
  registerUsageRoute(app, options);
  registerWebSocketRoute(app, options, allowedHostnames);
  registerTerminalRoutes(app, {
    token: options.token,
    allowedHostnames,
    ptyManager: options.ptyManager,
  });
  if (!options.embedded) registerYoutubeRoutes(app, options.token, allowedHostnames);
  if (!options.embedded) registerChatUploadRoute(app, options.token, allowedHostnames);

  // ── Listen ──────────────────────────────────────────────────

  await app.listen({ host, port: options.port ?? 0 });
  const address = app.server.address();
  const port = typeof address === 'object' ? (address?.port ?? 0) : 0;

  return { app, port };
}

// ── YouTube Music sign-in (fork feature) ───────────────────────

/**
 * `/api/youtube/login?token=…` sends a privileged office to Google's consent
 * page; Google comes back to `/api/youtube/callback`, which must be listed as
 * an authorized redirect URI on the OAuth client (exactly
 * `http://<host the office was opened at>/api/youtube/callback`).
 */
function registerYoutubeRoutes(
  app: FastifyInstance,
  token: string,
  allowedHostnames: ReadonlySet<string>,
): void {
  app.get('/api/youtube/login', async (request, reply) => {
    const hostname = normalizeHostname(request.headers.host);
    if (!standaloneTokenValid(request.url, token) || !hostname || !allowedHostnames.has(hostname)) {
      return reply.code(403).send('Open this from the office (its URL carries the token).');
    }
    const redirectUri = `http://${request.headers.host}/api/youtube/callback`;
    const url = youtubeLoginUrl(redirectUri, `/?token=${encodeURIComponent(token)}`);
    if (!url) return reply.code(404).send('No Google OAuth client installed on this host.');
    return reply.redirect(url);
  });

  app.get('/api/youtube/callback', async (request, reply) => {
    const query = request.query as Record<string, string | undefined>;
    reply.type('text/plain; charset=utf-8');
    if (query.error) return reply.code(400).send(`Google sign-in failed: ${query.error}`);
    try {
      const back = await youtubeCallback(query.code ?? '', query.state ?? '');
      if (!back)
        return reply.code(400).send('Unknown or expired sign-in. Start again from the office.');
      return reply.redirect(back);
    } catch (err) {
      return reply.code(502).send((err as Error).message);
    }
  });
}

/**
 * Fork feature: a file for an agent from the chat window (pasted, dropped or picked),
 * the raw bytes with `?token=…&name=…`. Answers the saved file's path, which the user's
 * message then carries (chatUploads.ts).
 */
function registerChatUploadRoute(
  app: FastifyInstance,
  token: string,
  allowedHostnames: ReadonlySet<string>,
): void {
  void app.register(async (scope) => {
    scope.addContentTypeParser(
      'application/octet-stream',
      { parseAs: 'buffer', bodyLimit: CHAT_UPLOAD_MAX_BYTES },
      (_request, body, done) => done(null, body),
    );
    scope.post('/api/chat/upload', async (request, reply) => {
      const hostname = normalizeHostname(request.headers.host);
      if (
        !standaloneTokenValid(request.url, token) ||
        !hostname ||
        !allowedHostnames.has(hostname)
      ) {
        return reply.code(403).send('Open this from the office (its URL carries the token).');
      }
      const body = request.body;
      if (!Buffer.isBuffer(body) || body.length === 0) return reply.code(400).send('Empty file.');
      const name = new URL(request.url, 'http://localhost').searchParams.get('name') ?? 'file';
      return { path: saveUpload(name, body) };
    });
    // The chat shows uploaded images back (its thumbnails), by saved name.
    scope.get<{ Params: { name: string } }>('/api/chat/uploads/:name', async (request, reply) => {
      const hostname = normalizeHostname(request.headers.host);
      if (
        !standaloneTokenValid(request.url, token) ||
        !hostname ||
        !allowedHostnames.has(hostname)
      ) {
        return reply.code(403).send('Open this from the office (its URL carries the token).');
      }
      const file = readUpload(request.params.name);
      if (!file) return reply.code(404).send('No such upload.');
      if (!file.type.startsWith('image/')) reply.header('Content-Disposition', 'attachment');
      return reply.header('X-Content-Type-Options', 'nosniff').type(file.type).send(file.body);
    });
    // A Markdown or HTML file an agent named in the chat, as plain text for the viewer
    // (never served as HTML here: the viewer shows it in a sandboxed frame).
    scope.get('/api/chat/file', async (request, reply) => {
      const hostname = normalizeHostname(request.headers.host);
      if (
        !standaloneTokenValid(request.url, token) ||
        !hostname ||
        !allowedHostnames.has(hostname)
      ) {
        return reply.code(403).send('Open this from the office (its URL carries the token).');
      }
      const asked = new URL(request.url, 'http://localhost').searchParams.get('path') ?? '';
      const file = viewableFile(asked);
      if ('error' in file) return reply.code(file.status).send(file.error);
      let body: Buffer;
      try {
        body = fs.readFileSync(file.path);
      } catch {
        return reply.code(403).send('Unreadable.');
      }
      return reply
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'no-store')
        .type('text/plain; charset=utf-8')
        .send(body);
    });

    // Fork: one folder level for the library explorer (same places as the file route).
    scope.get('/api/chat/dir', async (request, reply) => {
      const hostname = normalizeHostname(request.headers.host);
      if (
        !standaloneTokenValid(request.url, token) ||
        !hostname ||
        !allowedHostnames.has(hostname)
      ) {
        return reply.code(403).send('Open this from the office (its URL carries the token).');
      }
      const asked = new URL(request.url, 'http://localhost').searchParams.get('path') ?? '';
      const dir = viewableDir(asked);
      if ('error' in dir) return reply.code(dir.status).send(dir.error);
      return reply.header('Cache-Control', 'no-store').send(dir);
    });
  });
}

// ── Health ──────────────────────────────────────────────────────

function registerHealthRoute(app: FastifyInstance): void {
  app.get('/api/health', async () => ({
    status: 'ok',
    uptime: Math.floor((Date.now() - startTime) / 1000),
    pid: process.pid,
  }));
}

// ── Hook Events ────────────────────────────────────────────────

function registerHookRoute(app: FastifyInstance, options: HttpServerOptions): void {
  app.post<{
    Params: { providerId: string };
    Body: Record<string, unknown>;
  }>(
    `${HOOK_API_PREFIX}/:providerId`,
    {
      preHandler: bearerAuth(options.token),
      schema: {
        params: {
          type: 'object',
          properties: {
            providerId: { type: 'string', pattern: '^[a-z0-9-]+$' },
          },
          required: ['providerId'],
        },
      },
    },
    async (request, reply) => {
      const { providerId } = request.params;
      const event = request.body;

      if (event.session_id && event.hook_event_name) {
        options.onHookEvent?.(providerId, event);
      }

      reply.send('ok');
    },
  );
}

// ── Usage reports ──────────────────────────────────────────────

/** A provider's usage bridge reports the account's plan limits here. Stored,
 *  and passed on to the office when they moved (recordUsageReport). */
function registerUsageRoute(app: FastifyInstance, options: HttpServerOptions): void {
  app.post<{ Params: { providerId: string }; Body: unknown }>(
    `${USAGE_API_PREFIX}/:providerId`,
    {
      preHandler: bearerAuth(options.token),
      schema: {
        params: {
          type: 'object',
          properties: { providerId: { type: 'string', pattern: '^[a-z0-9-]+$' } },
          required: ['providerId'],
        },
      },
    },
    async (request, reply) => {
      const provider = hookProviderById(request.params.providerId);
      // Fork: a Claude session on an added account reports under that account.
      const key =
        provider?.id === 'claude' && isRecord(request.body)
          ? usageKey(accountOfConfigDir(request.body.config_dir))
          : provider?.id;
      if (provider && key && recordUsageReport(provider, request.body, Date.now(), key)) {
        options.store.broadcast({ ...usageLimitsMessage(key) });
      }
      const context = provider?.usageBridge?.normalizeContext(request.body);
      if (context) applyReportedContext(options.store, context);
      reply.send('ok');
    },
  );
}

// ── WebSocket ──────────────────────────────────────────────────

function registerWebSocketRoute(
  app: FastifyInstance,
  options: HttpServerOptions,
  allowedHostnames: ReadonlySet<string>,
): void {
  app.get('/ws', { websocket: true }, (socket, request) => {
    // CONNECTION gate. Embedded (VS Code) requires the Bearer token. Standalone
    // requires a same-origin handshake instead (isAllowedWebSocketOrigin), so a
    // non-browser local client with no Origin can still watch the office. What
    // may be DONE over an accepted connection is a separate question, decided
    // below.
    if (options.embedded) {
      if (!bearerTokenValid(request.headers.authorization, options.token)) {
        socket.close(WS_CLOSE_UNAUTHORIZED, 'unauthorized');
        return;
      }
    } else if (!isAllowedWebSocketOrigin(request.headers.origin, request.headers.host)) {
      socket.close(WS_CLOSE_FORBIDDEN_ORIGIN, 'forbidden origin');
      return;
    }

    // Both modes prove privilege with the SAME out-of-band secret, differently
    // carried: embedded sends the Bearer token it was handed in-process;
    // standalone sends the `?token=` the CLI printed in the local URL and the
    // SPA forwarded on this handshake, and it must arrive under an allowed Host
    // -- the same verdict the terminal socket applies. A network POSITION
    // never grants privilege, because every position is reproducible by a
    // forwarder; the Host allowlist can only take it away.
    let privileged = options.embedded;
    if (!options.embedded) {
      const verdict = standaloneHandshakeVerdict(
        request.url,
        request.headers.host,
        options.token,
        allowedHostnames,
      );
      privileged = verdict === 'privileged';
      if (verdict === 'untrusted-host') {
        // The operator has the right URL but reached us under a name they never
        // listed (typically a reverse proxy). Say how to fix it, or the session
        // silently stays watch-only.
        console.warn(
          `[Pixel Agents] Tokened connection via Host "${request.headers.host ?? ''}" is read-only: restart with --allowed-host <that name> to allow changes from it.`,
        );
      }
    }

    const { store } = options;

    // Pipe store events to WebSocket client
    const onAgentAdded = (id: number, agent: AgentState) => {
      safeSend(socket, agentCreatedMessage(id, agent));
      // Fork: an agent that joins later (a re-adopted teammate) brings its role along.
      const role = roleOf(agent);
      if (role) safeSend(socket, { type: 'agentRole', id, role });
      const nickname = nicknameOf(agent, getHookProvider());
      if (nickname) safeSend(socket, { type: 'agentNickname', id, nickname });
    };

    const onAgentRemoved = (id: number) => {
      safeSend(socket, { type: 'agentClosed', id });
    };

    const onBroadcast = (message: Record<string, unknown>) => {
      // The operator's account usage is not for read-only viewers.
      if (!privileged && PRIVILEGED_BROADCAST_TYPES.has(String(message.type))) return;
      safeSend(socket, message);
    };

    store.on('agentAdded', onAgentAdded);
    store.on('agentRemoved', onAgentRemoved);
    store.on('broadcast', onBroadcast);

    // Handle incoming client messages
    socket.on('message', (data: Buffer | string) => {
      try {
        const msg = JSON.parse(data.toString()) as Record<string, unknown>;
        if (!options.embedded && msg.type) {
          console.log('[Pixel Agents] WS client message:', msg.type);
        }
        handleClientMessage(msg, (m) => safeSend(socket, m), {
          store,
          runtime: options.runtime,
          cache: options.assetCache ?? null,
          onSetHooksEnabled: options.onSetHooksEnabled,
          onReloadAssets: options.onReloadAssets,
          packageRoot: options.packageRoot,
          privileged,
          ptyManager: options.ptyManager,
        });
      } catch {
        // Malformed JSON, ignore
      }
    });

    socket.on('close', () => {
      store.off('agentAdded', onAgentAdded);
      store.off('agentRemoved', onAgentRemoved);
      store.off('broadcast', onBroadcast);
    });
  });
}

// ── Auth Helper ────────────────────────────────────────────────

function bearerAuth(expectedToken: string) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!bearerTokenValid(request.headers.authorization, expectedToken)) {
      reply.code(401).send('unauthorized');
    }
  };
}

// ── Logging ────────────────────────────────────────────────────

/** Fastify's default request serializer, minus the token query. Exported so a
 *  test can pin that the secret never reaches the log line. */
export function serializeRequestForLog(request: FastifyRequest): Record<string, unknown> {
  return {
    method: request.method,
    url: redactTokenQuery(request.url),
    hostname: request.hostname,
    remoteAddress: request.ip,
    remotePort: request.socket.remotePort,
  };
}

// ── Utilities ──────────────────────────────────────────────────

function safeSend(
  socket: { send: (data: string) => void; readyState: number },
  message: Record<string, unknown>,
): void {
  // WebSocket.OPEN = 1
  if (socket.readyState === 1) {
    socket.send(JSON.stringify(message));
  }
}
