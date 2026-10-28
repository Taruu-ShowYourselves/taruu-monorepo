/**
 * The cascade reads (docs/FIGMA_PRINT.md §3.1) on DevTools matched-styles
 * answers built by hand: each case is one rule of how an authored token
 * reaches a computed value.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bindingsOf, keywordsOf } from './cascade.mjs';

/** One author rule, its declarations in source order. */
const rule = (declarations) => ({ rule: { origin: 'regular', style: { cssProperties: Object.entries(declarations).map(([name, value]) => ({ name, value })) } } });

/** A matched-styles answer: the element's own rules, then each ancestor's, nearest first. */
const match = (own, ...ancestors) => ({ matchedCSSRules: own.map(rule), inherited: ancestors.map((rules) => ({ matchedCSSRules: rules.map(rule) })) });

describe('bound colours', () => {
  it('take the parent token through a reset that declares inherit', () => {
    const bind = bindingsOf(match([{ color: 'inherit' }], [{ color: 'var(--np-ink)' }]));
    assert.deepEqual(bind.color, { value: 'var(--np-ink)', chains: [['--np-ink']] });
  });

  it('take the parent token through currentcolor', () => {
    const bind = bindingsOf(match([{ color: 'currentcolor' }], [{ color: 'var(--np-paper)' }]));
    assert.deepEqual(bind.color?.chains, [['--np-paper']]);
  });

  it('give a border drawn in currentcolor the element colour chain', () => {
    const bind = bindingsOf(match([{ color: 'var(--np-red-ink)', 'border-block-end': '1px solid currentcolor' }]));
    assert.deepEqual(bind['border-bottom-color']?.chains, [['--np-red-ink']]);
  });

  it('give a background mixed from currentcolor the element colour chain', () => {
    const bind = bindingsOf(match([{ background: 'color-mix(in srgb, currentcolor 12%, transparent)' }], [{ color: 'var(--np-ink)' }]));
    assert.deepEqual(bind['background-color']?.chains, [['--np-ink']]);
  });

  it('leave a literal unbound', () => {
    assert.equal(bindingsOf(match([{ color: '#191816' }])).color, undefined);
  });

  it('follow a token through the aliases its ancestors declare', () => {
    const bind = bindingsOf(match([{ color: 'var(--np-ink)' }], [{ '--np-ink': 'var(--press-ink)' }]));
    assert.deepEqual(bind.color?.chains, [['--np-ink', '--press-ink']]);
  });
});

describe('defaulting keywords', () => {
  it('take the parent token through inherit on a property that does not inherit', () => {
    const bind = bindingsOf(match([{ 'background-color': 'inherit' }], [{ 'background-color': 'var(--np-paper)' }]));
    assert.deepEqual(bind['background-color'], { value: 'var(--np-paper)', chains: [['--np-paper']] });
  });

  it('read only the parent through inherit on a property that does not inherit', () => {
    assert.equal(bindingsOf(match([{ 'border-radius': 'inherit' }], [], [{ 'border-radius': 'var(--bento-fillet)' }]))['border-top-right-radius'], undefined);
  });

  it('take the parent token through unset on a property that inherits', () => {
    assert.deepEqual(bindingsOf(match([{ color: 'unset' }], [{ color: 'var(--np-ink)' }])).color?.chains, [['--np-ink']]);
  });

  it('leave unset unbound on a property that does not inherit', () => {
    assert.equal(bindingsOf(match([{ padding: 'unset' }], [{ padding: 'var(--space-2)' }]))['padding-top'], undefined);
  });

  it('leave initial unbound', () => {
    assert.equal(bindingsOf(match([{ color: 'initial' }], [{ color: 'var(--np-ink)' }])).color, undefined);
  });

  it('leave revert and revert-layer unbound rather than read the parent', () => {
    for (const keyword of ['revert', 'revert-layer']) assert.equal(bindingsOf(match([{ color: keyword }], [{ color: 'var(--np-ink)' }])).color, undefined, keyword);
  });

  it('read the all shorthand as the keyword of every property it sets', () => {
    const bind = bindingsOf(match([{ color: 'var(--np-red)', 'padding-top': 'var(--space-2)', all: 'unset' }], [{ color: 'var(--np-ink)' }]));
    assert.deepEqual([bind.color?.chains, bind['padding-top']], [[['--np-ink']], undefined]);
  });

  it('follow a custom property declared inherit to its parent declaration', () => {
    const bind = bindingsOf(match([{ '--np-ink': 'inherit', color: 'var(--np-ink)' }], [{ '--np-ink': 'var(--press-ink)' }]));
    assert.deepEqual(bind.color?.chains, [['--np-ink', '--press-ink']]);
  });
});

describe('bound boxes', () => {
  it('do not inherit a property that does not inherit', () => {
    assert.equal(bindingsOf(match([], [{ 'background-color': 'var(--np-paper)' }]))['background-color'], undefined);
  });

  it('resolve the inline start to the right of a right-to-left box', () => {
    assert.deepEqual(bindingsOf(match([{ 'padding-inline-start': 'var(--space-2)' }]))['padding-right'], { value: 'var(--space-2)', chains: [['--space-2']] });
  });

  it('resolve the inline start to the left of a left-to-right box', () => {
    const bind = bindingsOf(match([{ 'padding-inline-start': 'var(--space-2)' }]), 'ltr');
    assert.deepEqual([bind['padding-left'], bind['padding-right']], [{ value: 'var(--space-2)', chains: [['--space-2']] }, undefined]);
  });

  it('give a logical pair its start then its end along the direction', () => {
    const pair = match([{ 'padding-inline': 'var(--space-2) var(--space-4)' }]);
    const sides = (direction) => ['padding-right', 'padding-left'].map((side) => bindingsOf(pair, direction)[side]?.value);
    assert.deepEqual(sides('rtl'), ['var(--space-2)', 'var(--space-4)']);
    assert.deepEqual(sides('ltr'), ['var(--space-4)', 'var(--space-2)']);
  });

  it('split a border colour pair between its start and end sides', () => {
    const bind = bindingsOf(match([{ 'border-block-color': 'var(--np-ink) var(--np-red)' }]));
    assert.deepEqual([bind['border-top-color']?.chains, bind['border-bottom-color']?.chains], [[['--np-ink']], [['--np-red']]]);
  });

  it('turn a logical corner with the direction', () => {
    const corner = match([{ 'border-start-start-radius': 'var(--bento-fillet)' }]);
    assert.deepEqual([Object.keys(bindingsOf(corner)), Object.keys(bindingsOf(corner, 'ltr'))], [['border-top-right-radius'], ['border-top-left-radius']]);
  });

  it('split a radius at its own slash, not at one inside calc()', () => {
    const bind = bindingsOf(match([{ padding: 'calc(var(--space-12) / 2) var(--space-4)', 'border-radius': 'var(--space-2) var(--space-4) / 1px' }]));
    const values = ['padding-top', 'padding-right', 'border-top-left-radius', 'border-top-right-radius'].map((physical) => bind[physical]?.value);
    assert.deepEqual(values, ['calc(var(--space-12) / 2)', 'var(--space-4)', 'var(--space-2)', 'var(--space-4)']);
  });
});

describe('declared keywords', () => {
  // Every inset starts `auto`, so an element that declares none has four.
  const FREE = { top: 'auto', right: 'auto', bottom: 'auto', left: 'auto' };
  const insets = (keywords) => Object.fromEntries(Object.entries(keywords).filter(([name]) => name in FREE));

  it('record auto margins by physical side', () => {
    assert.deepEqual(keywordsOf(match([{ 'margin-block-start': 'auto' }])), { ...FREE, 'margin-top': 'auto' });
    assert.deepEqual(keywordsOf(match([{ margin: '0 auto' }])), { ...FREE, 'margin-right': 'auto', 'margin-left': 'auto' });
  });

  it('record an auto margin on the side the element direction gives it', () => {
    assert.deepEqual(keywordsOf(match([{ 'margin-inline-end': 'auto' }]), 'ltr'), { ...FREE, 'margin-right': 'auto' });
    assert.deepEqual(keywordsOf(match([{ 'margin-inline-end': 'auto' }])), { ...FREE, 'margin-left': 'auto' });
  });

  it('record the insets a box leaves auto, declared or not', () => {
    assert.deepEqual(insets(keywordsOf(match([{ inset: '0' }]))), {});
    assert.deepEqual(insets(keywordsOf(match([{ top: '0', 'inset-inline-start': '1rem' }]))), { bottom: 'auto', left: 'auto' });
    assert.deepEqual(insets(keywordsOf(match([{ 'inset-inline-start': '1rem' }]), 'ltr')), { top: 'auto', right: 'auto', bottom: 'auto' });
    assert.deepEqual(insets(keywordsOf(match([{ 'inset-block': '0 auto', 'inset-inline': 'auto 0' }]))), { bottom: 'auto', right: 'auto' });
  });

  it('read an inset reset to its initial value as auto', () => {
    assert.deepEqual(insets(keywordsOf(match([{ inset: '0' }, { top: 'initial', left: 'unset' }]))), { top: 'auto', left: 'auto' });
  });
});
