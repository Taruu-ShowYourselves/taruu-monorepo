/**
 * The print backend's plan (docs/FIGMA_PRINT.md §3.5), read as data: nothing
 * here runs docker or the Supabase CLI.
 *
 *   node --test apps/web/scripts/design/figma-print/backend.test.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import {
  BACKEND_SETTINGS,
  EPOCH_SETTING,
  FIXTURE_DIR,
  FIXTURE_MEMBER,
  MEMBER_SETTINGS,
  PORT_KEYS,
  configOf,
  envFieldsOf,
  foreignOf,
  isEmpty,
  ownedOf,
  planBackend,
  portsIn,
  portsOf,
  projectIdIn,
  redact,
  schemasIn,
  stackOf,
  stackPlanOf,
  unknownPortKeysOf,
} from './backend.mjs';
import { APP, CONFIG } from './config.mjs';

const REPO = path.resolve(APP, '../..');
const RUN = '/scratch/print-run';
const planned = (overrides = {}) => planBackend({ runDir: RUN, ...overrides });
const { first, last } = CONFIG.backend.ports;
const inBlock = (port) => port >= first && port <= last;

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'figma-print-backend-'));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));

/** A repository of its own under the scratch directory: a config, one migration and a seed. */
function repoWith(config, migrations = ['20240101000000_initial_schema.sql']) {
  const repo = fs.mkdtempSync(path.join(scratch, 'repo-'));
  fs.mkdirSync(path.join(repo, 'supabase', 'migrations'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'supabase', 'config.toml'), config);
  fs.writeFileSync(path.join(repo, 'supabase', 'seed.sql'), '-- seed\n');
  for (const name of migrations) fs.writeFileSync(path.join(repo, 'supabase', 'migrations', name), '-- migration\n');
  return repo;
}

describe('the backend plan', () => {
  it('draws every port the CLI opens from the block, in order, each once', () => {
    const plan = planned();
    assert.equal(plan.ok, true, plan.error);
    assert.deepEqual(
      plan.ports.map(({ table, key }) => [table, key]),
      PORT_KEYS.map(([table, key]) => [table, key])
    );
    assert.deepEqual(
      plan.ports.map(({ port }) => port),
      PORT_KEYS.map((_, at) => first + at)
    );
    assert.ok(plan.ports.every(({ port }) => inBlock(port)));
  });

  it('writes a config whose every port lies in the block and which names the project', () => {
    const plan = planned();
    const config = plan.files.find((file) => file.to.endsWith('/supabase/config.toml')).text;
    const named = portsIn(config);
    assert.ok(named.length >= PORT_KEYS.length);
    assert.deepEqual(named.filter(({ port }) => !inBlock(port)), []);
    assert.equal(new Set(named.map(({ port }) => port)).size, named.length);
    assert.equal(projectIdIn(config), CONFIG.backend.projectId);
    assert.equal(plan.projectId, CONFIG.backend.projectId);
  });

  it('covers every port key the repository config names', () => {
    const repoConfig = fs.readFileSync(path.join(REPO, 'supabase', 'config.toml'), 'utf8');
    const known = new Set(PORT_KEYS.map(([table, key]) => `${table}.${key}`));
    assert.deepEqual(portsIn(repoConfig).filter(({ table, key }) => !known.has(`${table}.${key}`)), []);
  });

  it('keeps the repository settings, exposes each boundary schema and runs the auth service', () => {
    const repoConfig = fs.readFileSync(path.join(REPO, 'supabase', 'config.toml'), 'utf8');
    const plan = planned();
    const config = plan.files[0].text;
    const boundary = fs.readdirSync(path.join(FIXTURE_DIR, 'boundary')).map((name) => name.replace(/\.sql$/, ''));
    assert.deepEqual(schemasIn(config), [...new Set([...schemasIn(repoConfig), ...boundary])]);
    assert.deepEqual(plan.schemas, schemasIn(config));
    assert.ok(BACKEND_SETTINGS.every(({ table, key, value }) => config.split('\n').some((line, at, lines) => line === `${key} = ${value}` && lines.slice(0, at).reverse().find((one) => one.startsWith('['))?.trim() === `[${table}]`)));
    assert.match(config, /major_version = 15/);
  });

  it('lays the workdir out under the run directory: config, boundary stand-ins first, every migration, the seed with the fixture after it', () => {
    const plan = planned();
    assert.equal(plan.workdir, path.join(RUN, 'backend'));
    assert.equal(plan.marker, path.join(RUN, 'backend.json'));
    assert.ok(plan.files.every((file) => file.to.startsWith(`${plan.workdir}/supabase/`)));
    const migrations = plan.files.filter((file) => file.to.includes('/supabase/migrations/')).map((file) => path.basename(file.to));
    const repoMigrations = fs.readdirSync(path.join(REPO, 'supabase', 'migrations')).filter((name) => name.endsWith('.sql')).sort();
    const boundary = fs.readdirSync(path.join(FIXTURE_DIR, 'boundary')).sort();
    assert.deepEqual(migrations, [...boundary.map((name, at) => `${String(at + 1).padStart(14, '0')}_figma_print_boundary_${name}`), ...repoMigrations]);
    assert.deepEqual([...migrations].sort(), migrations, 'the CLI applies them in name order');
    const seed = plan.files.find((file) => file.to.endsWith('/supabase/seed.sql'));
    const fixture = fs.readdirSync(FIXTURE_DIR).filter((name) => name.endsWith('.sql')).sort();
    const settings = [`SET ${EPOCH_SETTING} = '${CONFIG.backend.epoch}';`, `SET ${MEMBER_SETTINGS.id} = '${CONFIG.backend.member.id}';`, `SET ${MEMBER_SETTINGS.email} = '${CONFIG.backend.member.email}';`].join('\n');
    assert.deepEqual(
      seed.concat.map((part) => part.from ?? part.text),
      [path.join(REPO, 'supabase', 'seed.sql'), settings, ...fixture.map((name) => path.join(FIXTURE_DIR, name))]
    );
  });

  it('digests the fixture, its boundary, the migrations, the seed, the epoch, the member and what the stack runs', () => {
    const plan = planned();
    const names = plan.inputs.map((input) => input.name);
    assert.ok(names.includes('seed.sql'));
    assert.ok(names.includes('epoch'));
    assert.equal(plan.inputs.find((input) => input.name === 'member').text, `${CONFIG.backend.member.id} ${CONFIG.backend.member.email}`);
    assert.equal(plan.inputs.find((input) => input.name === 'config.toml').text, plan.files.find((file) => file.to.endsWith('/supabase/config.toml')).text);
    assert.equal(plan.inputs.find((input) => input.name === 'exclude').text, CONFIG.backend.exclude.join(','));
    assert.ok(names.some((name) => name.startsWith('boundary/')));
    assert.ok(names.some((name) => name.startsWith('fixture/')));
    assert.ok(names.some((name) => name.startsWith('migrations/')));
  });

  it('runs every CLI call with the one workdir, writes the CLI template there first, stops with --no-backup, and never reaches a linked project', () => {
    const { calls, workdir, template } = planned();
    const cli = Object.values(calls).filter((call) => call.command === 'supabase');
    assert.deepEqual(Object.keys(calls).filter((name) => calls[name].command === 'supabase'), ['version', 'init', 'start', 'status', 'stop']);
    for (const call of cli) {
      assert.deepEqual(call.args.slice(-2), ['--workdir', workdir]);
      assert.ok(!call.args.some((arg) => ['--linked', 'link', 'push', '--all', '--project-ref', '--db-url'].includes(arg)), call.args.join(' '));
    }
    assert.deepEqual(calls.init.args.slice(0, 1), ['init']);
    assert.equal(template, path.join(workdir, 'supabase', 'config.toml'));
    assert.deepEqual(calls.stop.args.slice(0, 2), ['stop', '--no-backup']);
    assert.deepEqual(calls.status.args.slice(0, 3), ['status', '-o', 'env']);
    assert.deepEqual(calls.start.args.slice(0, 3), ['start', '--exclude', CONFIG.backend.exclude.join(',')]);
  });

  it('takes the project by creating its network, as the CLI names it and labels it, with every port it publishes on loopback alone', () => {
    const { calls, network, projectId } = planned();
    assert.equal(network, `supabase_network_${projectId}`);
    assert.equal(calls.lock.command, 'docker');
    assert.deepEqual(calls.lock.args.slice(0, 2), ['network', 'create']);
    assert.equal(calls.lock.args.at(-1), network);
    const flags = (flag) => calls.lock.args.flatMap((arg, at) => (calls.lock.args[at - 1] === flag ? [arg] : []));
    assert.deepEqual(flags('--label'), [`com.supabase.cli.project=${projectId}`, `com.docker.compose.project=${projectId}`, `figma-print.run=${path.basename(RUN)}`]);
    assert.deepEqual(flags('--opt'), ['com.docker.network.bridge.host_binding_ipv4=127.0.0.1']);
  });

  it('holds the one member of CONFIG.backend, which the seed hands the fixture and the fixture never spells out', () => {
    assert.deepEqual({ ...FIXTURE_MEMBER }, CONFIG.backend.member);
    const fixture = fs.readdirSync(FIXTURE_DIR).filter((name) => name.endsWith('.sql')).map((name) => fs.readFileSync(path.join(FIXTURE_DIR, name), 'utf8')).join('\n');
    assert.ok(!fixture.includes(FIXTURE_MEMBER.id), 'the fixture writes the member under the id the seed sets');
    assert.ok(!fixture.includes(FIXTURE_MEMBER.email), 'the fixture writes the member under the address the seed sets');
    for (const setting of Object.values(MEMBER_SETTINGS)) assert.ok(fixture.includes(`current_setting('${setting}')`), setting);
    const settings = planned().files.find((file) => file.to.endsWith('/supabase/seed.sql')).concat.find((part) => part.text?.includes(EPOCH_SETTING)).text;
    assert.match(settings, new RegExp(`SET ${MEMBER_SETTINGS.id.replace('.', '\\.')} = '${FIXTURE_MEMBER.id}';`));
    assert.match(settings, new RegExp(`SET ${MEMBER_SETTINGS.email.replace('.', '\\.')} = '${FIXTURE_MEMBER.email.replaceAll('.', '\\.')}';`));
  });

  it('refuses a relative run directory, a bad project id, a short or clashing port block and an epoch that is not an instant', () => {
    assert.equal(planned({ runDir: 'relative/run' }).ok, false);
    assert.equal(planned({ backend: { ...CONFIG.backend, projectId: 'no spaces; allowed' } }).ok, false);
    assert.equal(planned({ backend: { ...CONFIG.backend, ports: { first, last: first + PORT_KEYS.length - 2 } } }).ok, false);
    assert.equal(planned({ backend: { ...CONFIG.backend, ports: { first: 80, last: 99 } } }).ok, false);
    assert.equal(planned({ taken: [first + 3] }).ok, false);
    assert.equal(planned({ backend: { ...CONFIG.backend, epoch: "2026-10-26'; drop table users; --" } }).ok, false);
    assert.equal(planned({ backend: { ...CONFIG.backend, epoch: '2026-10-26' } }).ok, false);
    for (const member of [{ id: "x'; drop table users; --", email: 'reader@figma-print.test' }, { ...CONFIG.backend.member, email: 'reader@example.com' }, { ...CONFIG.backend.member, email: "o'reader@figma-print.test" }, undefined]) {
      assert.equal(planned({ backend: { ...CONFIG.backend, member } }).ok, false, JSON.stringify(member));
    }
  });

  it('refuses a config that would open a port outside the block, and a repository with no fixture', () => {
    const outside = repoWith('[api]\nport = 54321\n\n[inbucket]\nport = 54324\n');
    const refused = planned({ repo: outside });
    assert.equal(refused.ok, false);
    assert.match(refused.error, /\[inbucket\] port = 54324, outside the block/);
    const empty = fs.mkdtempSync(path.join(scratch, 'fixture-'));
    assert.match(planned({ repo: repoWith('[api]\nport = 54321\n'), fixtureDir: empty }).error, /no fixture/);
  });

  it('refuses, and does not throw, where the fixture, the migrations, the config or the seed is missing', () => {
    assert.deepEqual(planned({ fixtureDir: path.join(scratch, 'no-such-fixture') }), { ok: false, error: `no fixture in ${path.join(scratch, 'no-such-fixture')}` });
    const bare = fs.mkdtempSync(path.join(scratch, 'bare-'));
    assert.match(planned({ repo: bare }).error, /^no migrations in /);
    const noConfig = repoWith('');
    fs.rmSync(path.join(noConfig, 'supabase', 'config.toml'));
    assert.match(planned({ repo: noConfig }).error, /^no config in /);
    const noSeed = repoWith('[api]\nport = 54321\n');
    fs.rmSync(path.join(noSeed, 'supabase', 'seed.sql'));
    assert.match(planned({ repo: noSeed }).error, /^no seed in /);
  });

  it('plans a stop from the run directory alone, the same stack whatever sources the start read', () => {
    const stack = stackPlanOf({ runDir: RUN });
    assert.equal(stack.ok, true);
    const plan = planned();
    for (const key of ['projectId', 'workdir', 'marker', 'network', 'ports', 'api', 'db', 'calls', 'env']) assert.deepEqual(stack[key], plan[key], key);
    assert.equal(stack.files, undefined);
    assert.equal(stackPlanOf({ runDir: 'relative/run' }).ok, false);
  });
});

describe('the CLI’s own template', () => {
  it('names no port key the block does not draw: each one PORT_KEYS holds is known, commented or not, and a remote server’s port is none the stack opens', () => {
    // The port keys of the 2.118 template, as it lays them out: a commented SMTP table names the port of the mail server auth sends through.
    const template = ['project_id = "x"', '[api]', 'port = 54321', '[db]', 'port = 54322', 'shadow_port = 54320', '[db.pooler]', 'port = 54329', '[studio]', 'port = 54323', '[local_smtp]', 'port = 54324', '# smtp_port = 54325', '[auth.email]', 'otp_length = 6', '# [auth.email.smtp]', '# enabled = true', '# port = 587', '[auth.sms]', 'max_frequency = "5s"', '[edge_runtime]', 'inspector_port = 8083', '[analytics]', 'port = 54327'].join('\n');
    assert.deepEqual(unknownPortKeysOf(template), []);
    assert.deepEqual(unknownPortKeysOf('[auth.email.smtp]\nport = 587\n'), []);
  });

  it('names a port key a newer CLI opens that the block would not draw, commented out or not', () => {
    assert.deepEqual(unknownPortKeysOf('[api]\nport = 54321\n[realtime]\n# port = 54330\n[mcp]\nport = 54331\nmax_rows = 1000\n# [studio.mcp]\n# port = 54332\n'), ['realtime.port', 'mcp.port', 'studio.mcp.port']);
  });
});

describe('config.toml as data', () => {
  const ports = portsOf({ first: 60000, last: 60019 }).ports;

  it('replaces a key in its table, adds a missing key under its table, and a missing table at the end', () => {
    const text = '# comment\n[api]\nport = 54321 # the API\nschemas = ["public"]\n\n[db]\nport = 54322\n';
    const config = configOf(text, { projectId: 'p', ports });
    assert.equal(projectIdIn(config), 'p');
    assert.deepEqual(
      portsIn(config).map(({ table, key, port }) => `${table}.${key}=${port}`).sort(),
      ports.map(({ table, key, port }) => `${table}.${key}=${port}`).sort()
    );
    assert.equal(configOf(config, { projectId: 'p', ports }), config, 'a second rewrite changes nothing');
    assert.match(config, /^project_id = "p"\n# comment\n\[api\]/);
  });

  it('reads commented keys as no keys and leaves them as they are', () => {
    assert.deepEqual(portsIn('[local_smtp]\n# smtp_port = 54325\nport = 1\n'), [{ table: 'local_smtp', key: 'port', port: 1 }]);
  });

  it('reads the exposed schemas, the CLI default when none are named', () => {
    assert.deepEqual(schemasIn('[api]\nschemas = ["public", "graphql_public"]\n'), ['public', 'graphql_public']);
    assert.deepEqual(schemasIn('[db]\nport = 1\n'), ['public']);
  });

  it('refuses a block too small for every port', () => {
    assert.equal(portsOf({ first: 60000, last: 60000 }).ok, false);
  });
});

describe('what docker holds', () => {
  const id = CONFIG.backend.projectId;
  const label = (project) => `com.docker.compose.project=${project},com.supabase.cli.project=${project}`;
  const empty = { volumes: [], containers: [], networks: [] };
  const ours = {
    volumes: [{ name: `supabase_db_${id}`, createdAt: '2026-10-30T19:52:56+02:00' }],
    containers: [{ name: `supabase_db_${id}`, id: 'c1' }],
    networks: [{ name: `supabase_network_${id}`, id: 'n1' }],
  };

  it("takes only the project's resources, by label or by the name the CLI gives them", () => {
    const rows = [
      { Name: `supabase_db_${id}`, Labels: label(id) },
      { Name: 'supabase_db_prodclone', Labels: label('prodclone') },
      { Name: `supabase_storage_${id}`, Labels: '' },
      { Name: 'unrelated', Labels: label(id) },
      { Name: `x_${id}`, Labels: '' },
    ];
    assert.deepEqual(ownedOf(rows, id).map((row) => row.Name), [`supabase_db_${id}`, `supabase_storage_${id}`, 'unrelated']);
    assert.deepEqual(ownedOf([{ Names: 'supabase_db_prodclone', Labels: label('prodclone') }], id), []);
  });

  it('calls foreign everything its marker does not name, a volume recreated under the same name included', () => {
    assert.deepEqual(foreignOf(empty, null), []);
    assert.equal(foreignOf(ours, null).length, 3, "with no marker, nothing is this run's");
    assert.deepEqual(foreignOf(ours, { inventory: ours }), []);
    const recreated = { ...ours, volumes: [{ ...ours.volumes[0], createdAt: '2026-10-31T00:00:00+02:00' }] };
    assert.deepEqual(foreignOf(recreated, { inventory: ours }), [`volume supabase_db_${id} 2026-10-31T00:00:00+02:00`]);
    assert.equal(isEmpty(empty), true);
    assert.equal(isEmpty(ours), false);
  });
});

describe('status -o env as data', () => {
  const plan = planned();
  const fields = {
    API_URL: `http://127.0.0.1:${plan.api}`,
    DB_URL: `postgresql://postgres:postgres@127.0.0.1:${plan.db}/postgres`,
    ANON_KEY: 'anon-value',
    SERVICE_ROLE_KEY: 'service-value',
  };
  const text = Object.entries(fields).map(([name, value]) => `${name}="${value}"`).join('\n');

  it('reads quoted and bare values', () => {
    assert.deepEqual(envFieldsOf(`${text}\nBARE=value\nnot a field\n`), { ...fields, BARE: 'value' });
  });

  it("hands back the stack only when its API and database are this plan's loopback ports", () => {
    const read = stackOf(envFieldsOf(text), plan);
    assert.equal(read.ok, true);
    assert.deepEqual(read.stack, { apiUrl: fields.API_URL, anonKey: 'anon-value', serviceRoleKey: 'service-value', dbUrl: fields.DB_URL });
    assert.equal(stackOf({ ...fields, API_URL: 'http://127.0.0.1:54321' }, plan).ok, false);
    assert.equal(stackOf({ ...fields, API_URL: `http://example.test:${plan.api}` }, plan).ok, false);
    assert.equal(stackOf({ ...fields, DB_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' }, plan).ok, false);
    assert.match(stackOf({ API_URL: fields.API_URL, DB_URL: fields.DB_URL }, plan).error, /ANON_KEY, SERVICE_ROLE_KEY/);
  });

  it('redacts every key, token and password a failure would show', () => {
    const shown = redact(
      [
        'anon key: eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.c2lnbmF0dXJl',
        'Secret key: sb_secret_abc123',
        'DB URL: postgresql://postgres:hunter2@127.0.0.1:55461/postgres',
        'SERVICE_ROLE_KEY="service-value"',
        'S3 Access Key: 625729a08b95bf1b7ff351a663f3a23c',
      ].join('\n')
    );
    for (const secret of ['eyJ', 'sb_secret_abc123', 'hunter2', 'service-value', '625729a08b95bf1b7ff351a663f3a23c']) assert.ok(!shown.includes(secret), secret);
    assert.match(shown, /127\.0\.0\.1:55461/);
  });
});
