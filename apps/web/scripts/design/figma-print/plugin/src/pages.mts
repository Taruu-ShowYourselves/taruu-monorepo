/**
 * The pages the plugin writes, by role (docs/FIGMA_PRINT.md §8): found by the
 * role they carry, adopted on the first run by the node id the plan names,
 * or created while the file's plan allows another page. No other page is
 * read or written.
 */
import { err, ok, type Result } from 'neverthrow';
import type { FileSpec } from '../../plan/schema.mts';
import { attempt, attemptSync } from './failure.mts';
import { ENTRY, read, write } from './keys.mts';

export type PageSpec = FileSpec['pages'][number];
export type Role = PageSpec['role'];
export type Pages = ReadonlyMap<Role, PageNode>;

const byRole = (role: Role): PageNode | null => figma.root.children.find((page) => read(page, ENTRY.role) === role) ?? null;

/** The page the plan names for a role, when it carries no role yet. */
async function adoptable(spec: PageSpec): Promise<PageNode | null> {
  const node = await figma.getNodeByIdAsync(spec.adopt);
  return node?.type === 'PAGE' && read(node, ENTRY.role) === '' ? node : null;
}

/** A new page; the file's plan refuses one past its page limit, and the refusal is the reason. */
const created = (spec: PageSpec): Result<PageNode, string> =>
  attemptSync(() => figma.createPage()).mapErr((message) => `the file has no ${spec.role} page, and a new one was refused: ${message}`);

async function pageFor(spec: PageSpec): Promise<Result<PageNode, string>> {
  const found = byRole(spec.role) ?? (await adoptable(spec));
  const page = found ? ok(found) : created(spec);
  return page.map((node) => {
    write(node, ENTRY.role, spec.role);
    if (node.name !== spec.name) node.name = spec.name;
    return node;
  });
}

async function pagesFor(file: FileSpec): Promise<Result<Pages, string>> {
  const pages = new Map<Role, PageNode>();
  for (const spec of file.pages) {
    const page = await pageFor(spec);
    if (page.isErr()) return err(page.error);
    await page.value.loadAsync();
    pages.set(spec.role, page.value);
  }
  return ok(pages);
}

/** Every page the plan writes, loaded; the first page that cannot be had stops the print, a page Figma refuses to find or load among them. */
export async function preparePages(file: FileSpec): Promise<Result<Pages, string>> {
  return attempt(() => pagesFor(file))
    .mapErr((message) => `the pages the plan writes could not be had: ${message}`)
    .andThen((pages) => pages);
}

/** A role's page; preflight proved every role the plan names has one. */
export function pageOf(pages: Pages, role: Role): PageNode {
  const page = pages.get(role);
  if (!page) throw new Error(`no ${role} page`);
  return page;
}
