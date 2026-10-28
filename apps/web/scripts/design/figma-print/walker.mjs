/**
 * Chrome's layout unit, in px. Chrome lays boxes out in sixty-fourths of a
 * pixel, so a box or lead read at that grain is the one it laid out, where a
 * coarser grain drifts across a long run of boxes.
 */
export const LAYOUT_UNIT = 1 / 64;

/**
 * The in-page half of `measure.mjs` (docs/FIGMA_PRINT.md §3.1): it reads the
 * rendered page and returns it as a tree of boxes, computed styles and text
 * line boxes. Playwright serialises this function into the page, so it closes
 * over nothing and imports nothing: the layout unit it rounds to comes in its
 * options.
 *
 * Every element under the root gets a `data-fp` id in document order on the
 * first call, so the second print's walk names the same elements and the
 * DevTools protocol can find them. That attribute is the only write to the
 * page; the line probes are added after the walk and removed before it returns.
 *
 * @param {{ root: string, styleProps: readonly string[], placeholderProps: readonly string[], layoutUnit: number }} options
 */
export function walk(options) {
  const root = document.querySelector(options.root) ?? document.body;
  const sx = window.scrollX;
  const sy = window.scrollY;
  const round = (value) => Math.round(value / options.layoutUnit) * options.layoutUnit;
  const boxOf = (rect) => [round(rect.left + sx), round(rect.top + sy), round(rect.width), round(rect.height)];

  let next = Number(root.getAttribute('data-fp-next') ?? '0');
  const idOf = (element) => {
    let id = element.getAttribute('data-fp');
    if (id === null) {
      id = String(next++);
      element.setAttribute('data-fp', id);
    }
    return id;
  };
  idOf(root);
  for (const element of root.querySelectorAll('*')) idOf(element);
  root.setAttribute('data-fp-next', String(next));

  /** Distinct computed-style dictionaries, shared by index. */
  const styles = [];
  const styleIndex = new Map();
  const intern = (dict) => {
    const key = JSON.stringify(dict);
    let index = styleIndex.get(key);
    if (index === undefined) {
      index = styles.length;
      styles.push(dict);
      styleIndex.set(key, index);
    }
    return index;
  };
  const read = (computed, props) => {
    const dict = {};
    for (const prop of props) dict[prop] = computed.getPropertyValue(prop);
    return dict;
  };

  const dataOf = (element) => {
    const data = {};
    for (const attribute of element.attributes) {
      if (attribute.name.startsWith('data-') && attribute.name !== 'data-fp' && attribute.name !== 'data-fp-next') {
        data[attribute.name.slice(5)] = attribute.value;
      }
    }
    return data;
  };
  const ATTRS = ['aria-label', 'aria-hidden', 'aria-pressed', 'role', 'dir', 'href', 'type', 'placeholder', 'alt', 'hreflang', 'lang'];
  const attrsOf = (element) => {
    const attrs = {};
    for (const name of ATTRS) {
      const value = element.getAttribute(name);
      if (value !== null) attrs[name] = value;
    }
    return attrs;
  };

  const lineBoxesOf = (textNode) => {
    const range = document.createRange();
    range.selectNodeContents(textNode);
    return [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0).map(boxOf);
  };

  /*
   * Chrome reports text as glyph rects, and a line box sits off their centre
   * by however the face's metrics round. One hidden line per distinct face,
   * size and line height measures it: the probe's own box is its line box, so
   * a text's `lead` is how far its line box starts above its glyph rect.
   */
  const LEAD_PROPS = ['font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant', 'font-feature-settings', 'font-variation-settings', 'line-height'];
  const leadKeyOf = (computed) => JSON.stringify(LEAD_PROPS.map((prop) => computed.getPropertyValue(prop)));
  const awaitingLead = [];
  const measureLeads = () => {
    const samples = new Map();
    for (const { key, sample } of awaitingLead) if (!samples.has(key)) samples.set(key, sample);
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position: absolute; top: 0; left: 0; visibility: hidden; pointer-events: none';
    const probes = new Map();
    for (const [key, sample] of samples) {
      const probe = document.createElement('div');
      probe.style.cssText = 'position: absolute; top: 0; left: 0; margin: 0; padding: 0; border: 0; white-space: pre';
      JSON.parse(key).forEach((value, at) => probe.style.setProperty(LEAD_PROPS[at], value));
      probe.textContent = sample;
      host.append(probe);
      probes.set(key, probe);
    }
    document.body.append(host);
    const leads = new Map();
    for (const [key, probe] of probes) {
      const range = document.createRange();
      range.selectNodeContents(probe);
      const glyphs = [...range.getClientRects()].find((rect) => rect.height > 0);
      if (glyphs) leads.set(key, round(glyphs.top - probe.getBoundingClientRect().top));
    }
    host.remove();
    for (const { kid, key } of awaitingLead) if (leads.has(key)) kid.lead = leads.get(key);
  };

  /** An SVG with every computed paint written onto its shapes, so it imports without the page's CSS. */
  const SVG_PAINT = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'opacity'];
  const svgOf = (svg, box) => {
    const clone = svg.cloneNode(true);
    const source = [svg, ...svg.querySelectorAll('*')];
    const target = [clone, ...clone.querySelectorAll('*')];
    source.forEach((element, index) => {
      const copy = target[index];
      const computed = getComputedStyle(element);
      copy.removeAttribute('class');
      copy.removeAttribute('style');
      copy.removeAttribute('data-fp');
      if (computed.display === 'none' || computed.visibility === 'hidden') {
        copy.setAttribute('display', 'none');
        return;
      }
      if (element === svg) return;
      for (const prop of SVG_PAINT) {
        const value = computed.getPropertyValue(prop);
        if (value) copy.setAttribute(prop, value);
      }
    });
    clone.setAttribute('width', String(box[2]));
    clone.setAttribute('height', String(box[3]));
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    return clone.outerHTML;
  };

  const visit = (element, parentId, index, at) => {
    const computed = getComputedStyle(element);
    const id = element.getAttribute('data-fp');
    const tag = element.tagName.toLowerCase();
    const node = {
      id,
      parent: parentId,
      index,
      at,
      tag,
      cls: [...element.classList],
      data: dataOf(element),
      attrs: attrsOf(element),
      box: boxOf(element.getBoundingClientRect()),
      style: intern(read(computed, options.styleProps)),
    };
    if (computed.display === 'none') {
      node.none = true;
      return node;
    }
    if (tag === 'svg') {
      node.svg = svgOf(element, node.box);
      return node;
    }
    if (tag === 'img') {
      node.img = { src: element.currentSrc || element.src, natural: [element.naturalWidth, element.naturalHeight] };
      return node;
    }
    if (tag === 'canvas') {
      node.canvas = { size: [element.width, element.height] };
      return node;
    }
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      const value = tag === 'select' ? element.selectedOptions?.[0]?.textContent ?? '' : element.value;
      node.field = { value, placeholder: element.getAttribute('placeholder') ?? '', placeholderStyle: read(getComputedStyle(element, '::placeholder'), options.placeholderProps) };
      return node;
    }
    const kids = [];
    let elementIndex = 0;
    element.childNodes.forEach((child, childIndex) => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        kids.push(visit(child, id, elementIndex++, childIndex));
      } else if (child.nodeType === Node.TEXT_NODE && child.nodeValue.trim() !== '') {
        const kid = { text: child.nodeValue, at: childIndex, lines: lineBoxesOf(child) };
        awaitingLead.push({ kid, key: leadKeyOf(computed), sample: child.nodeValue.replace(/\s+/g, ' ').trim().slice(0, 48) });
        kids.push(kid);
      }
    });
    if (kids.length > 0) node.kids = kids;
    return node;
  };

  const tree = visit(root, null, 0, 0);
  measureLeads();

  const stageStyle = getComputedStyle(root);
  const tokenNames = new Set();
  const collect = (rules) => {
    for (const rule of rules) {
      if (rule.style) for (const name of rule.style) if (name.startsWith('--')) tokenNames.add(name);
      if (rule.cssRules) collect(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      collect(sheet.cssRules);
    } catch {
      /* a cross-origin sheet declares no token of ours */
    }
  }
  const tokens = {};
  for (const name of [...tokenNames].sort()) tokens[name] = stageStyle.getPropertyValue(name).trim();

  const fonts = [...document.fonts].filter((face) => face.status === 'loaded').map((face) => ({ family: face.family.replace(/^["']|["']$/g, ''), weight: face.weight, style: face.style }));

  return {
    url: location.pathname,
    lang: document.documentElement.lang,
    dir: getComputedStyle(document.documentElement).direction,
    viewport: [window.innerWidth, window.innerHeight],
    page: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
    print: root.getAttribute('data-print'),
    root: tree,
    styles,
    tokens,
    fonts,
  };
}
