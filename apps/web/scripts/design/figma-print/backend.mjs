/**
 * The print backend (docs/FIGMA_PRINT.md §3.5): a disposable local Supabase
 * stack of its own, which the fixture build reads as a visitor or as the one
 * member it holds. It starts from a workdir generated inside the run
 * directory: the repository's `supabase/config.toml` under CONFIG.backend's
 * project id, with every port the CLI opens drawn from CONFIG.backend's block,
 * the repository's migrations, and its seed with the print fixture
 * (`fixture/*.sql`, in file-name order) appended. That one workdir serves
 * start, status and stop.
 *
 * It never reaches another stack. Before it starts, nothing on the machine may
 * carry its project id. The run then takes the project: it creates the
 * project's network itself, which docker creates once, so of two runs racing
 * for the project one gets it and the other refuses, and the network holds
 * every port the stack publishes to this machine's loopback, where the CLI
 * would publish them on every interface. The network stands for the stack's
 * whole life, so it is the project's lock too, and one a run left behind is
 * refused, never taken over. What the run created is recorded in a marker in
 * the run directory; it stops only that, with `--no-backup`, and refuses a
 * stack holding a volume, container or network the marker does not name. The
 * keys are read from `status -o env` as data and handed back in memory:
 * nothing here prints, logs or writes them, and the CLI's own output is kept
 * in memory and shown, redacted, only when a step fails.
 *
 * The run is planned as data (`planBackend`, and for a stop, which needs no
 * sources, `stackPlanOf`) and only then performed, so the plan is tested
 * without docker.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { APP, CONFIG } from './config.mjs';
import { digestOf, INPUTS, workingDigestOf } from './inputs.mjs';
import { isLoopback } from './session.mjs';

const HERE = import.meta.dirname;
/** The repository's top level, whose `supabase/` the workdir is generated from. */
const REPO = path.resolve(APP, '../..');
/** The fixture rows, appended to the seed in file-name order. */
export const FIXTURE_DIR = path.join(HERE, 'fixture');

/** The one member the fixture holds (CONFIG.backend.member); `fixture/*.sql` writes their rows under the id and address the seed hands it (MEMBER_SETTINGS). */
export const FIXTURE_MEMBER = Object.freeze({ id: CONFIG.backend.member.id, email: CONFIG.backend.member.email });

/** The label the Supabase CLI puts on every container, volume and network of a project. */
const PROJECT_LABEL = 'com.supabase.cli.project';
/** The other label the CLI puts on a project's network, which the network this run creates carries as the CLI's own would. */
const COMPOSE_LABEL = 'com.docker.compose.project';
/** The label naming the run that created the project's network. */
const RUN_LABEL = 'figma-print.run';
/** The bridge option that publishes a network's ports on one host address, unless a container names its own. */
const HOST_BINDING = 'com.docker.network.bridge.host_binding_ipv4';
/** The address the stack's ports are published on: this machine's loopback, so nothing off the machine reaches the stack. */
const STACK_HOST = '127.0.0.1';
/** A project id the CLI accepts, which is also safe inside a docker name. */
const PROJECT_ID = /^[A-Za-z0-9_-]+$/;

/**
 * Every port the CLI can open, by table and key of `config.toml`, in the order
 * the block hands them out. Each run writes the installed CLI's own template
 * (`supabase init`) into its workdir first and refuses a CLI whose template
 * names a port key, commented or not, that neither this table nor
 * REMOTE_PORT_KEYS holds, and the plan refuses a generated config that names
 * any port outside the block.
 */
export const PORT_KEYS = /** @type {const} */ ([
  ['api', 'port'],
  ['db', 'port'],
  ['db', 'shadow_port'],
  ['db.pooler', 'port'],
  ['studio', 'port'],
  ['local_smtp', 'port'],
  ['local_smtp', 'smtp_port'],
  ['local_smtp', 'pop3_port'],
  ['analytics', 'port'],
  ['edge_runtime', 'inspector_port'],
]);

/**
 * The port keys of `config.toml` that name a port of a service elsewhere,
 * which the stack calls out to and the CLI never opens here: the SMTP server
 * auth sends mail through.
 */
export const REMOTE_PORT_KEYS = /** @type {const} */ ([['auth.email.smtp', 'port']]);

/**
 * The settings the backend sets over the repository's: services hosted
 * Supabase runs whatever the repository's local config says, which the site
 * reads, so the stack runs them too. The CLI reports the API keys only while
 * auth runs, and the site's live surfaces (`useLiveTallies`) subscribe over
 * Realtime, where a stack without it leaves them reconnecting.
 */
export const BACKEND_SETTINGS = [
  { table: 'auth', key: 'enabled', value: 'true' },
  { table: 'realtime', key: 'enabled', value: 'true' },
];

/** The environment the CLI and docker run with: what finds docker, and nothing that could steer the stack (no `SUPABASE_*`). */
const CLI_ENV = ['PATH', 'HOME', 'TMPDIR', 'DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_CONFIG', 'DOCKER_CERT_PATH', 'DOCKER_TLS_VERIFY'];
/** Set on every CLI call: no telemetry leaves the machine. */
const CLI_FIXED_ENV = { DO_NOT_TRACK: '1' };

/** The fields of `status -o env` the run hands back, by the name it hands each under. */
export const STATUS_FIELDS = { apiUrl: 'API_URL', anonKey: 'ANON_KEY', serviceRoleKey: 'SERVICE_ROLE_KEY', dbUrl: 'DB_URL' };

/**
 * The session setting the fixture reads its epoch from: the seed sets it from
 * CONFIG.backend.epoch ahead of the fixture, so the instant lives in one place.
 */
export const EPOCH_SETTING = 'figma_print.epoch';
/** The session settings the fixture reads its member from, which the seed sets from CONFIG.backend.member beside the epoch. */
export const MEMBER_SETTINGS = { id: 'figma_print.member_id', email: 'figma_print.member_email' };
/** An instant as CONFIG.backend.epoch must give it, which is also safe inside a SQL literal. */
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
/** A member id as the fixture writes one, which is also safe inside a SQL literal. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** A member address under the reserved `.test` domain, which no mail reaches and which is safe inside a SQL literal. */
const TEST_ADDRESS = /^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.test$/;

/** The output a failed CLI call shows, at most, from its end. */
const FAILURE_TAIL_LINES = 40;

const messageOf = (error) => (error instanceof Error ? error.message : String(error));

/* ------------------------------------------------------------------ config.toml */

const HEADER = /^\s*\[\[?\s*([^[\]#]+?)\s*\]\]?\s*(?:#.*)?$/;
const KEY = /^\s*([A-Za-z0-9_-]+)\s*=\s*(.*?)\s*(?:#.*)?$/;

/** The table each line of a config sits in, '' for the top-level keys above the first header. */
const tableOfLines = (lines) =>
  lines.reduce((tables, line) => [...tables, HEADER.exec(line)?.[1] ?? tables.at(-1) ?? ''], /** @type {string[]} */ ([]));

/** `lines` with `key = value` set in `table`: the key's line replaced, or added under the table's header, or the table added at the end. */
function setKey(lines, { table, key, value }) {
  const tables = tableOfLines(lines);
  const entry = `${key} = ${value}`;
  const at = lines.findIndex((line, index) => tables[index] === table && !HEADER.test(line) && KEY.exec(line)?.[1] === key);
  if (at >= 0) return lines.with(at, entry);
  if (table === '') return [entry, ...lines];
  const header = lines.findIndex((line) => HEADER.exec(line)?.[1] === table);
  if (header >= 0) return [...lines.slice(0, header + 1), entry, ...lines.slice(header + 1)];
  return [...lines, '', `[${table}]`, entry];
}

/**
 * The repository's config under the print's project id and ports, with the
 * API exposing `schemas` when given and BACKEND_SETTINGS set; every other
 * setting as the repository has it.
 */
export const configOf = (text, { projectId, ports, schemas }) =>
  [
    { table: '', key: 'project_id', value: JSON.stringify(projectId) },
    ...ports.map(({ table, key, port }) => ({ table, key, value: String(port) })),
    ...(schemas ? [{ table: 'api', key: 'schemas', value: JSON.stringify(schemas) }] : []),
    ...BACKEND_SETTINGS,
  ]
    .reduce(setKey, text.split('\n'))
    .join('\n');

/** The raw value of `key` in `table` ('' for a top-level key), or null. */
const valueIn = (text, table, key) => {
  const lines = text.split('\n');
  const tables = tableOfLines(lines);
  const at = lines.findIndex((line, index) => tables[index] === table && !HEADER.test(line) && KEY.exec(line)?.[1] === key);
  return at >= 0 ? KEY.exec(lines[at])[2] : null;
};

/** The schemas a config exposes to the API: its `[api] schemas`, or the CLI's own default of `public` alone. */
export const schemasIn = (text) => {
  const value = valueIn(text, 'api', 'schemas');
  return value === null ? ['public'] : JSON.parse(value);
};

/** Every port a config names, with its table and key: each key that is `port` or ends in `_port`, commented-out keys aside. */
export function portsIn(text) {
  const lines = text.split('\n');
  const tables = tableOfLines(lines);
  return lines.flatMap((line, index) => {
    const match = HEADER.test(line) ? null : KEY.exec(line);
    return match && (match[1] === 'port' || match[1].endsWith('_port')) ? [{ table: tables[index], key: match[1], port: Number(match[2]) }] : [];
  });
}

/** A port key a config names, commented out or not: a `# key = 54321` line still names one the CLI opens at its default. */
const PORT_KEY_LINE = /^\s*#?\s*([A-Za-z0-9_-]+)\s*=\s*\d+\s*(?:#.*)?$/;
/** A table header, commented out or not: a commented key sits in the last header above it of either kind. */
const ANY_HEADER = /^\s*#?\s*\[\[?\s*([^[\]#]+?)\s*\]\]?\s*(?:#.*)?$/;
const COMMENTED = /^\s*#/;

/**
 * The port keys of a config the CLI's template names, as `table.key`,
 * commented keys included, that neither PORT_KEYS nor REMOTE_PORT_KEYS
 * holds: each a port the block would not draw, which the stack could open
 * at the CLI's default. A key stands in the last real header above it, and a
 * commented one in the last header of either kind.
 */
export function unknownPortKeysOf(text) {
  const known = new Set([...PORT_KEYS, ...REMOTE_PORT_KEYS].map(([table, key]) => `${table}.${key}`));
  const { named } = text.split('\n').reduce(
    ({ table, shown, named: found }, line) => {
      const header = ANY_HEADER.exec(line)?.[1];
      if (header !== undefined) return { table: COMMENTED.test(line) ? table : header, shown: header, named: found };
      const key = PORT_KEY_LINE.exec(line)?.[1];
      const port = key && (key === 'port' || key.endsWith('_port'));
      return { table, shown, named: port ? [...found, `${COMMENTED.test(line) ? shown : table}.${key}`] : found };
    },
    { table: '', shown: '', named: /** @type {string[]} */ ([]) }
  );
  return [...new Set(named)].filter((name) => !known.has(name));
}

/** The project id a config names, or null. */
export const projectIdIn = (text) => {
  const value = valueIn(text, '', 'project_id');
  return value === null ? null : JSON.parse(value);
};

/** The ports of PORT_KEYS drawn in order from the block, or why the block cannot hold them. */
export function portsOf({ first, last }, keys = PORT_KEYS) {
  if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1024 || last > 65535 || last < first) {
    return { ok: false, error: `the port block ${first}-${last} is not a range of unprivileged ports` };
  }
  if (last - first + 1 < keys.length) return { ok: false, error: `the port block ${first}-${last} holds ${last - first + 1} ports and the CLI opens ${keys.length}` };
  return { ok: true, ports: keys.map(([table, key], at) => ({ table, key, port: first + at })) };
}

/** The loopback ports the rest of the print serves on, which the block must stay clear of. */
const takenPorts = () => [CONFIG.base, CONFIG.backend.base, `http://${CONFIG.receiver.host}:${CONFIG.receiver.port}`].map((url) => Number(new URL(url).port));

/* ------------------------------------------------------------------ the plan */

/** The `.sql` files of `dir` in name order, or null where there is no such directory. */
const sqlFilesIn = (dir) =>
  fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
        .map((entry) => entry.name)
        .sort()
    : null;

/**
 * The stack of the run directory `runDir`, as data, or why there is none:
 * its project, workdir, marker, network, ports and every CLI and docker call
 * the run makes, each CLI call with the one `--workdir`. It needs no sources,
 * so a stop is planned from the run directory alone. `backend` and `taken`
 * default to CONFIG.backend and the ports the rest of the print serves on; a
 * test passes its own.
 */
export function stackPlanOf({ runDir, backend = CONFIG.backend, taken = takenPorts() }) {
  if (typeof runDir !== 'string' || !path.isAbsolute(runDir)) return { ok: false, error: `the run directory must be an absolute path, not ${runDir}` };
  const { projectId } = backend;
  if (!PROJECT_ID.test(projectId ?? '')) return { ok: false, error: `${projectId} is not a project id the CLI accepts` };
  const allocated = portsOf(backend.ports);
  if (!allocated.ok) return allocated;
  const { ports } = allocated;
  const clash = ports.filter(({ port }) => taken.includes(port));
  if (clash.length > 0) return { ok: false, error: `the port block holds ${clash.map(({ port }) => port).join(', ')}, which the print serves on` };

  const workdir = path.join(runDir, 'backend');
  const run = path.basename(runDir);
  // The name the CLI gives a project's network, so its start takes this one up rather than making its own.
  const network = `supabase_network_${projectId}`;
  const cli = (...args) => ({ command: 'supabase', args: [...args, '--workdir', workdir] });
  const docker = (...args) => ({ command: 'docker', args });
  return {
    ok: true,
    projectId,
    runDir,
    run,
    workdir,
    marker: path.join(runDir, 'backend.json'),
    template: path.join(workdir, 'supabase', 'config.toml'),
    network,
    ports,
    api: ports.find(({ table, key }) => table === 'api' && key === 'port').port,
    db: ports.find(({ table, key }) => table === 'db' && key === 'port').port,
    env: CLI_ENV,
    calls: {
      version: cli('--version'),
      init: cli('init'),
      lock: docker('network', 'create', '--label', `${PROJECT_LABEL}=${projectId}`, '--label', `${COMPOSE_LABEL}=${projectId}`, '--label', `${RUN_LABEL}=${run}`, '--opt', `${HOST_BINDING}=${STACK_HOST}`, network),
      start: cli('start', '--exclude', backend.exclude.join(',')),
      status: cli('status', '-o', 'env'),
      stop: cli('stop', '--no-backup'),
    },
    startMs: backend.startMs,
  };
}

/**
 * The print backend of the run directory `runDir`, as data, or why there is
 * none: its stack (`stackPlanOf`), the workdir's files, the app whose fixture
 * input (inputs.mjs) the run digests as it reads it, and the inputs the
 * fixture's identity digests. `repo` and `fixtureDir` default to the
 * repository and the fixture; a test passes its own.
 */
export function planBackend({ runDir, repo = REPO, fixtureDir = FIXTURE_DIR, backend = CONFIG.backend, taken = takenPorts() }) {
  const stack = stackPlanOf({ runDir, backend, taken });
  if (!stack.ok) return stack;
  const { projectId, ports } = stack;

  const source = path.join(repo, 'supabase');
  const migrations = sqlFilesIn(path.join(source, 'migrations'));
  if (!migrations?.length) return { ok: false, error: `no migrations in ${path.join(source, 'migrations')}` };
  const fixture = sqlFilesIn(fixtureDir);
  if (!fixture?.length) return { ok: false, error: `no fixture in ${fixtureDir}` };
  const repoConfigFile = path.join(source, 'config.toml');
  if (!fs.statSync(repoConfigFile, { throwIfNoEntry: false })?.isFile()) return { ok: false, error: `no config in ${repoConfigFile}` };
  // A schema another service owns, which the migrations or the site meet, gets a
  // stand-in (fixture/boundary/<schema>.sql): a migration of its own ahead of the
  // repository's, versioned as they are, and the API exposes the schema.
  const boundaryDir = path.join(fixtureDir, 'boundary');
  const width = migrations[0].indexOf('_');
  const boundary = (sqlFilesIn(boundaryDir) ?? []).map((name, at) => ({
    name,
    schema: name.slice(0, -'.sql'.length),
    from: path.join(boundaryDir, name),
    migration: `${String(at + 1).padStart(width, '0')}_figma_print_boundary_${name}`,
  }));
  if (boundary.some(({ migration }) => migration >= migrations[0])) return { ok: false, error: `the boundary stand-ins do not sort before ${migrations[0]}` };

  const repoConfig = fs.readFileSync(repoConfigFile, 'utf8');
  const schemas = [...new Set([...schemasIn(repoConfig), ...boundary.map(({ schema }) => schema)])];
  const config = configOf(repoConfig, { projectId, ports, schemas });
  const named = portsIn(config);
  const outside = named.filter(({ port }) => !ports.some((one) => one.port === port));
  if (outside.length > 0) return { ok: false, error: `the generated config opens ${outside.map(({ table, key, port }) => `[${table}] ${key} = ${port}`).join(', ')}, outside the block` };
  if (new Set(named.map(({ port }) => port)).size !== named.length) return { ok: false, error: 'the generated config opens one port twice' };
  if (projectIdIn(config) !== projectId) return { ok: false, error: 'the generated config does not carry the project id' };

  if (!ISO_INSTANT.test(backend.epoch ?? '') || !Number.isFinite(Date.parse(backend.epoch))) return { ok: false, error: `the epoch ${backend.epoch} is not an ISO instant in UTC` };
  const { member } = backend;
  if (!UUID.test(member?.id ?? '') || !TEST_ADDRESS.test(member?.email ?? '')) return { ok: false, error: `the member ${member?.id} <${member?.email}> is not a uuid with an address under .test` };
  const seed = path.join(source, 'seed.sql');
  if (!fs.statSync(seed, { throwIfNoEntry: false })?.isFile()) return { ok: false, error: `no seed in ${seed}` };
  const settings = [
    `SET ${EPOCH_SETTING} = '${backend.epoch}';`,
    `SET ${MEMBER_SETTINGS.id} = '${member.id}';`,
    `SET ${MEMBER_SETTINGS.email} = '${member.email}';`,
  ].join('\n');

  const target = path.join(stack.workdir, 'supabase');
  return {
    ...stack,
    schemas,
    // The app of `repo`, whose fixture input (inputs.mjs) names what the backend reads.
    app: path.join(repo, path.relative(REPO, APP)),
    files: [
      { to: path.join(target, 'config.toml'), text: config },
      ...boundary.map(({ from, migration }) => ({ to: path.join(target, 'migrations', migration), from })),
      ...migrations.map((name) => ({ to: path.join(target, 'migrations', name), from: path.join(source, 'migrations', name) })),
      // The fixture is appended to the seed: the CLI applies it right after the repository's rows, in the session the settings are set in.
      {
        to: path.join(target, 'seed.sql'),
        concat: [
          { label: 'supabase/seed.sql', from: seed },
          { label: 'figma-print: the instant the fixture is written against and its member (CONFIG.backend.epoch, CONFIG.backend.member)', text: settings },
          ...fixture.map((name) => ({ label: `figma-print/fixture/${name}`, from: path.join(fixtureDir, name) })),
        ],
      },
    ],
    inputs: [
      ...boundary.map(({ name, from }) => ({ name: `boundary/${name}`, from })),
      ...fixture.map((name) => ({ name: `fixture/${name}`, from: path.join(fixtureDir, name) })),
      ...migrations.map((name) => ({ name: `migrations/${name}`, from: path.join(source, 'migrations', name) })),
      { name: 'seed.sql', from: seed },
      { name: 'epoch', text: backend.epoch },
      { name: 'member', text: `${member.id} ${member.email}` },
      // What the stack runs: the generated config, its settings and ports with it, and the services left out.
      { name: 'config.toml', text: config },
      { name: 'exclude', text: backend.exclude.join(',') },
    ],
  };
}

/* ------------------------------------------------------------------ reading what it is given */

/** `status -o env` as data: each `NAME=value` line, its value unquoted. */
export function envFieldsOf(text) {
  const unquote = (value) => {
    if (!/^".*"$/.test(value)) return value;
    try {
      return JSON.parse(value);
    } catch {
      return value.slice(1, -1);
    }
  };
  return Object.fromEntries(
    text
      .split('\n')
      .map((line) => /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line.trim()))
      .filter(Boolean)
      .map(([, name, value]) => [name, unquote(value)])
  );
}

/**
 * The stack's URL and keys out of the status fields, or why they are not the
 * plan's: a field missing, or a URL that is not this stack's loopback port.
 */
export function stackOf(fields, plan) {
  const missing = Object.entries(STATUS_FIELDS).filter(([, name]) => !fields[name]).map(([, name]) => name);
  if (missing.length > 0) return { ok: false, error: `status names no ${missing.join(', ')}` };
  const stack = Object.fromEntries(Object.entries(STATUS_FIELDS).map(([field, name]) => [field, fields[name]]));
  const portOf = (url) => (URL.canParse(url) ? Number(new URL(url).port) : NaN);
  if (!isLoopback(stack.apiUrl) || portOf(stack.apiUrl) !== plan.api) return { ok: false, error: `the API is not on loopback port ${plan.api}` };
  if (!isLoopback(stack.dbUrl) || portOf(stack.dbUrl) !== plan.db) return { ok: false, error: `the database is not on loopback port ${plan.db}` };
  return { ok: true, stack };
}

/** Output with every key, token, JWT and password in it replaced, for a failure to show. */
export const redact = (text) =>
  text
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[redacted]')
    .replace(/\bsb_(?:secret|publishable)_[\w-]+/g, '[redacted]')
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, '$1[redacted]@')
    .replace(/((?:key|secret|password|token)\w*["']?\s*[:=]\s*)["']?[^\s"']+["']?/gi, '$1[redacted]');

/** The last lines of a CLI call's output, redacted. */
const tailOf = ({ stdout, stderr }) => redact(`${stdout}\n${stderr}`.trim().split('\n').slice(-FAILURE_TAIL_LINES).join('\n'));

/* ------------------------------------------------------------------ what docker holds */

/** A docker label list (`a=b,c=d`) as a map. */
const labelsOf = (labels) => new Map((labels ?? '').split(',').filter(Boolean).map((pair) => [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]));

/**
 * The rows of a docker listing that belong to the project: labelled with its
 * id by the CLI, or named the way the CLI names a project's resources
 * (`supabase_<service>_<id>`), so a stack the label missed still counts.
 */
export function ownedOf(rows, projectId) {
  const named = (name) => name.startsWith('supabase_') && name.endsWith(`_${projectId}`) && name.length > `supabase__${projectId}`.length;
  return rows.filter((row) => labelsOf(row.Labels).get(PROJECT_LABEL) === projectId || named(row.Names ?? row.Name ?? ''));
}

/** One resource as the marker records it: a volume by name and creation time, a container or network by id. */
const itemsOf = ({ volumes, containers, networks }) => [
  ...volumes.map((one) => `volume ${one.name} ${one.createdAt}`),
  ...containers.map((one) => `container ${one.name} ${one.id}`),
  ...networks.map((one) => `network ${one.name} ${one.id}`),
];

/** The resources found that the marker does not name: each a stack this run did not create. */
export const foreignOf = (found, marker) => {
  const known = new Set(marker ? itemsOf(marker.inventory) : []);
  return itemsOf(found).filter((item) => !known.has(item));
};

/** Whether docker holds nothing of the project. */
export const isEmpty = (found) => itemsOf(found).length === 0;

/* ------------------------------------------------------------------ performing */

/** The CLI's environment, from the allowlist and nothing else. */
const envOf = (names) => ({ ...Object.fromEntries(names.filter((name) => process.env[name] !== undefined).map((name) => [name, process.env[name]])), ...CLI_FIXED_ENV });

/** Runs one command with its output kept in memory: `{ code, stdout, stderr }`, never shown here. */
const run = ({ command, args }, env, timeout = 0) =>
  new Promise((resolve) => {
    execFile(command, args, { env: envOf(env), maxBuffer: 64 * 1024 * 1024, timeout, encoding: 'utf8' }, (error, stdout, stderr) => {
      const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
      resolve({ code, stdout: stdout ?? '', stderr: `${stderr ?? ''}${error && typeof error.code !== 'number' ? `\n${messageOf(error)}` : ''}` });
    });
  });

/** A command's standard output, or an error naming the command and its redacted tail. */
async function output(call, env, timeout) {
  const result = await run(call, env, timeout);
  if (result.code !== 0) throw new Error(`${call.command} ${call.args.join(' ')} exited ${result.code}\n${tailOf(result)}`);
  return result.stdout;
}

/** What docker holds of the project now: its volumes with their creation times, its containers and its networks. */
async function inventoryOf(plan) {
  const docker = (...args) => output({ command: 'docker', args }, plan.env);
  const rows = async (...args) =>
    (await docker(...args, '--format', '{{json .}}'))
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  const [containers, volumes, networks] = await Promise.all([
    rows('container', 'ls', '--all', '--no-trunc'),
    rows('volume', 'ls'),
    rows('network', 'ls', '--no-trunc'),
  ]).then(([c, v, n]) => [ownedOf(c, plan.projectId), ownedOf(v, plan.projectId), ownedOf(n, plan.projectId)]);
  const created =
    volumes.length === 0
      ? new Map()
      : new Map(
          (await docker('volume', 'inspect', '--format', '{{.Name}}\t{{.CreatedAt}}', ...volumes.map((one) => one.Name)))
            .split('\n')
            .filter(Boolean)
            .map((line) => line.split('\t'))
        );
  const byName = (a, b) => a.name.localeCompare(b.name);
  return {
    volumes: volumes.map((one) => ({ name: one.Name, createdAt: created.get(one.Name) ?? '' })).sort(byName),
    containers: containers.map((one) => ({ name: one.Names, id: one.ID })).sort(byName),
    networks: networks.map((one) => ({ name: one.Name, id: one.ID })).sort(byName),
  };
}

/** Whether nothing answers on loopback at `port`. */
const portFree = (port) =>
  new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(true));
  });

/** The run directory, made if it is missing; refused unless only its owner may enter it. */
function privateDir(dir) {
  const stat = fs.statSync(dir, { throwIfNoEntry: false });
  if (!stat) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.chmodSync(dir, 0o700);
    return;
  }
  if (!stat.isDirectory()) throw new Error(`backend: ${dir} is not a directory`);
  if ((stat.mode & 0o077) !== 0 || (typeof process.getuid === 'function' && stat.uid !== process.getuid())) {
    throw new Error(`backend: ${dir} must be owned by this user and of mode 0700`);
  }
}

const readMarker = (plan) => {
  const marker = JSON.parse(fs.readFileSync(plan.marker, 'utf8'));
  if (marker.projectId !== plan.projectId || marker.workdir !== plan.workdir) throw new Error(`backend: ${plan.marker} is not this run's backend`);
  return marker;
};
const markerOf = (plan) => (fs.existsSync(plan.marker) ? readMarker(plan) : null);
const writeMarker = (plan, state, inventory) => {
  fs.writeFileSync(plan.marker, `${JSON.stringify({ projectId: plan.projectId, workdir: plan.workdir, state, inventory }, null, 2)}\n`, { mode: 0o600 });
  fs.chmodSync(plan.marker, 0o600);
};

/** Writes the workdir afresh: the rewritten config, the migrations, and the seed with the fixture after it. */
function writeWorkdir(plan) {
  fs.rmSync(plan.workdir, { recursive: true, force: true });
  for (const file of plan.files) {
    fs.mkdirSync(path.dirname(file.to), { recursive: true, mode: 0o700 });
    if (file.text !== undefined) fs.writeFileSync(file.to, file.text, { mode: 0o600 });
    else if (file.from) fs.copyFileSync(file.from, file.to);
    else fs.writeFileSync(file.to, file.concat.map(({ label, from, text }) => `-- ${label}\n${(text ?? fs.readFileSync(from, 'utf8')).trimEnd()}\n`).join('\n'), { mode: 0o600 });
  }
}

/**
 * What the run reads of its sources, before it copies them: the digest the
 * fixture's identity names (the fixture, its boundary stand-ins, epoch and
 * member, the migrations, the seed and the stack's config and services), and
 * the fixture input's working digest (inputs.mjs) of the app it reads from,
 * which the build stamps (`fixture`).
 */
const sourcesOf = (plan) => ({
  identity: digestOf(plan.inputs.map(({ name, from, text }) => [name, createHash('sha256').update(text ?? fs.readFileSync(from)).digest('hex')])),
  fixtureInput: workingDigestOf(plan.app, INPUTS.fixture.pathspecs),
});

/** The CLI's version, as `--version` prints it. */
const versionOf = async (plan) => (await output(plan.calls.version, plan.env)).split('\n').find((line) => /\d+\.\d+\.\d+/.test(line))?.trim() ?? '';

const refusal = (plan, foreign) =>
  new Error(`backend: docker holds ${foreign.length} resource(s) of project ${plan.projectId} that ${plan.marker} does not name, so they are not this run's; nothing was started or stopped:\n${foreign.join('\n')}`);

/**
 * Writes the installed CLI's own template into the workdir (`supabase init`)
 * and refuses a CLI whose template names a port key PORT_KEYS does not hold,
 * which the stack would open at its default, outside the block.
 */
async function checkTemplate(plan) {
  fs.rmSync(plan.workdir, { recursive: true, force: true });
  fs.mkdirSync(plan.workdir, { recursive: true, mode: 0o700 });
  await output(plan.calls.init, plan.env);
  const unknown = unknownPortKeysOf(fs.readFileSync(plan.template, 'utf8'));
  if (unknown.length > 0) throw new Error(`backend: the installed CLI opens ${unknown.join(', ')}, which PORT_KEYS does not draw from the block; add each to PORT_KEYS`);
}

/** Removes a network of the project this run created, by its id, where docker still holds it. */
const dropNetwork = (plan, network) => run({ command: 'docker', args: ['network', 'rm', network.id] }, plan.env);

/**
 * Takes the project for this run: creates the project's network, with every
 * port the stack publishes bound to loopback. Docker creates a name once, so
 * a run that finds the network made, by a run racing it or one that left it,
 * refuses and creates nothing. Docker then holds of the project that network
 * alone, or the run gives it up and refuses: a start never takes up what was
 * there before it.
 */
async function lock(plan) {
  const taken = await run(plan.calls.lock, plan.env);
  if (taken.code !== 0) throw new Error(`backend: project ${plan.projectId} is held by another run (its network ${plan.network} stands); nothing was started or stopped\n${tailOf(taken)}`);
  const found = await inventoryOf(plan);
  const ours = found.networks.filter((one) => one.name === plan.network);
  if (ours.length !== 1 || itemsOf(found).length !== 1) {
    await Promise.all(ours.map((one) => dropNetwork(plan, one)));
    throw new Error(`backend: docker holds more of project ${plan.projectId} than the network this run created; nothing was started:\n${itemsOf(found).join('\n')}`);
  }
  return found;
}

/**
 * Starts the print backend of `runDir`, or takes up the one this run already
 * started there, and hands back its URL, keys and database URL in memory with
 * the fixture's identity and the fixture input's digest of what it read
 * (`fixtureInput`). A start that fails is stopped (its own project only)
 * before the error is thrown, and so is one whose sources changed while it
 * started. `repo` and `fixtureDir` are the plan's sources (`planBackend`);
 * the project and its ports are always CONFIG.backend's.
 *
 * @param {{ runDir: string, repo?: string, fixtureDir?: string }} options
 * @returns {Promise<{ apiUrl: string, anonKey: string, serviceRoleKey: string, dbUrl: string, projectId: string, identity: { fixture: string, cli: string, project: string }, fixtureInput: string }>}
 */
export async function startBackend({ runDir, repo, fixtureDir }) {
  const plan = planBackend({ runDir, repo, fixtureDir });
  if (!plan.ok) throw new Error(`backend: ${plan.error}`);
  privateDir(plan.runDir);
  const marker = markerOf(plan);
  const found = await inventoryOf(plan);
  const foreign = foreignOf(found, marker);
  if (foreign.length > 0) throw refusal(plan, foreign);

  const running = marker?.state === 'running' && !isEmpty(found);
  // A start of this run that did not finish is cleared before the next one.
  if (!running && !isEmpty(found)) await stopBackend({ runDir });
  let read = null;
  if (!running) {
    const busy = (await Promise.all(plan.ports.map(async (one) => ((await portFree(one.port)) ? [] : [one])))).flat();
    if (busy.length > 0) throw new Error(`backend: something already answers on ${busy.map(({ table, key, port }) => `${port} ([${table}] ${key})`).join(', ')}`);
    await checkTemplate(plan);
    read = sourcesOf(plan);
    writeWorkdir(plan);
    writeMarker(plan, 'starting', await lock(plan));
    const started = await run(plan.calls.start, plan.env, plan.startMs);
    writeMarker(plan, started.code === 0 ? 'running' : 'failed', await inventoryOf(plan));
    if (started.code !== 0) {
      await stopBackend({ runDir }).catch((error) => console.error(messageOf(error)));
      throw new Error(`backend: supabase start exited ${started.code}\n${tailOf(started)}`);
    }
  }

  try {
    const now = sourcesOf(plan);
    // What the stack loaded is what was read before the copy only while the sources held still through the start.
    if (read && (now.identity !== read.identity || now.fixtureInput !== read.fixtureInput)) throw new Error('the fixture changed while the backend started; start it again');
    const stack = stackOf(envFieldsOf(await output(plan.calls.status, plan.env)), plan);
    if (!stack.ok) throw new Error(stack.error);
    return { ...stack.stack, projectId: plan.projectId, identity: { fixture: now.identity, cli: await versionOf(plan), project: plan.projectId }, fixtureInput: now.fixtureInput };
  } catch (error) {
    await stopBackend({ runDir }).catch((stopError) => console.error(messageOf(stopError)));
    throw new Error(`backend: ${messageOf(error)}`);
  }
}

/**
 * Stops the print backend this run started in `runDir`, deleting its volumes
 * (`--no-backup`) and the network it created, and removes its workdir and
 * marker. A run with no marker started nothing, so it stops nothing. It
 * refuses, and stops nothing, while docker holds anything of the project the
 * marker does not name, or when the workdir's config no longer names the
 * project. It needs no sources: the stop is planned from the run directory.
 *
 * @param {{ runDir: string }} options
 * @returns {Promise<void>}
 */
export async function stopBackend({ runDir }) {
  const plan = stackPlanOf({ runDir });
  if (!plan.ok) throw new Error(`backend: ${plan.error}`);
  const marker = markerOf(plan);
  if (marker) {
    const found = await inventoryOf(plan);
    const foreign = foreignOf(found, marker);
    if (foreign.length > 0) throw refusal(plan, foreign);
    if (found.containers.length + found.volumes.length > 0) {
      const config = path.join(plan.workdir, 'supabase', 'config.toml');
      const named = fs.existsSync(config) ? projectIdIn(fs.readFileSync(config, 'utf8')) : null;
      if (named !== plan.projectId) throw new Error(`backend: ${config} does not name project ${plan.projectId}; nothing was stopped`);
      await output(plan.calls.stop, plan.env);
    }
    // The network this run created, by the id its marker records, which the CLI's stop may leave; never one another run made since.
    const created = new Set(marker.inventory.networks.map((one) => one.id));
    const networks = (await inventoryOf(plan)).networks.filter((one) => created.has(one.id));
    await Promise.all(networks.map((one) => dropNetwork(plan, one)));
    const left = await inventoryOf(plan);
    if (!isEmpty(left)) throw new Error(`backend: after the stop docker still holds:\n${itemsOf(left).join('\n')}`);
  }
  fs.rmSync(plan.workdir, { recursive: true, force: true });
  fs.rmSync(plan.marker, { force: true });
}
