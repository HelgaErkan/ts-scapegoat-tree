import test from 'node:test';
import assert from 'node:assert/strict';
import { ScapegoatTree, Node } from '../src/index.js';

test('constructor validates alpha', () => {
  assert.throws(() => new ScapegoatTree(0.5), RangeError);
  assert.throws(() => new ScapegoatTree(1), RangeError);
  assert.throws(() => new ScapegoatTree(0.4), RangeError);
  assert.throws(() => new ScapegoatTree('0.75'), TypeError);
  assert.throws(() => new ScapegoatTree(NaN), TypeError);
  const t = new ScapegoatTree(0.6);
  assert.equal(t.alpha, 0.6);
  assert.equal(t.length, 0);
  assert.equal(t.height(), -1);
});

test('insert and get basic keys', () => {
  const t = new ScapegoatTree();
  assert.equal(t.insert(5, 'five'), true);
  assert.equal(t.insert(3, 'three'), true);
  assert.equal(t.insert(7, 'seven'), true);
  assert.equal(t.get(5), 'five');
  assert.equal(t.get(3), 'three');
  assert.equal(t.get(7), 'seven');
  assert.equal(t.get(4), undefined);
  assert.equal(t.length, 3);
});

test('insert replaces value for existing key and returns false', () => {
  const t = new ScapegoatTree();
  assert.equal(t.insert('a', 1), true);
  assert.equal(t.insert('a', 2), false);
  assert.equal(t.get('a'), 2);
  assert.equal(t.length, 1);
});

test('has reports membership', () => {
  const t = new ScapegoatTree();
  t.insert(1, 'one');
  t.insert(2, 'two');
  assert.equal(t.has(1), true);
  assert.equal(t.has(2), true);
  assert.equal(t.has(3), false);
  assert.equal(t.has(0), false);
});

test('delete removes leaves, one-child nodes, and two-child nodes', () => {
  const t = new ScapegoatTree();
  for (const k of [5, 3, 7, 2, 4, 6, 8]) {
    t.insert(k, k * 10);
  }
  assert.equal(t.delete(2), true); // leaf
  assert.equal(t.get(2), undefined);
  assert.equal(t.length, 6);

  assert.equal(t.delete(3), true); // one child (4)
  assert.equal(t.get(3), undefined);
  assert.equal(t.get(4), 40);
  assert.equal(t.length, 5);

  assert.equal(t.delete(7), true); // two children (6 and 8)
  assert.equal(t.get(7), undefined);
  assert.equal(t.get(6), 60);
  assert.equal(t.get(8), 80);
  assert.equal(t.length, 4);

  assert.equal(t.delete(99), false);
});

test('delete on empty tree returns false', () => {
  const t = new ScapegoatTree();
  assert.equal(t.delete(1), false);
});

test('delete the root', () => {
  const t = new ScapegoatTree();
  t.insert(10, 'root');
  assert.equal(t.delete(10), true);
  assert.equal(t.length, 0);
  assert.equal(t.root, null);
  assert.equal(t.get(10), undefined);
});

test('clear resets the tree', () => {
  const t = new ScapegoatTree();
  t.insert(1, 'a');
  t.insert(2, 'b');
  t.clear();
  assert.equal(t.length, 0);
  assert.equal(t.height(), -1);
  assert.equal(t.get(1), undefined);
  assert.equal(t.keys().length, 0);
});

test('entries, keys, values are in ascending key order', () => {
  const t = new ScapegoatTree();
  const keys = [9, 3, 1, 7, 5, 2, 8, 6, 4];
  for (const k of keys) {
    t.insert(k, k * 2);
  }
  const sorted = keys.slice().sort((a, b) => a - b);
  assert.deepEqual(t.keys(), sorted);
  assert.deepEqual(t.values(), sorted.map((k) => k * 2));
  assert.deepEqual(
    t.entries(),
    sorted.map((k) => ({ key: k, value: k * 2 })),
  );
});

test('height of empty tree is -1 and single node is 0', () => {
  const t = new ScapegoatTree();
  assert.equal(t.height(), -1);
  t.insert(1, 1);
  assert.equal(t.height(), 0);
});

test('inserting sorted keys keeps height within the scapegoat bound', () => {
  const alpha = 0.75;
  const t = new ScapegoatTree(alpha);
  const n = 1000;
  for (let i = 0; i < n; i++) {
    t.insert(i, i);
  }
  assert.equal(t.length, n);
  // The bound used by the implementation is log(maxSize)/log(1/alpha).
  // maxSize equals size here because we only inserted. Allow the exact bound;
  // rebuilds happen as soon as depth exceeds it, so height must not exceed it.
  const bound = Math.log(n) / Math.log(1 / alpha);
  assert.ok(t.height() <= bound, `height ${t.height()} exceeded bound ${bound}`);
});

test('stays balanced after interleaved inserts and deletes', () => {
  const t = new ScapegoatTree(0.75);
  for (let i = 0; i < 500; i++) {
    t.insert(i, i);
  }
  for (let i = 0; i < 500; i += 2) {
    t.delete(i);
  }
  for (let i = 500; i < 1000; i++) {
    t.insert(i, i);
  }
  assert.equal(t.length, 750);
  const bound = Math.log(t.maxSize) / Math.log(1 / 0.75);
  assert.ok(t.height() <= bound, `height ${t.height()} exceeded bound ${bound}`);
  // Sanity: all remaining keys are retrievable.
  for (let i = 1; i < 500; i += 2) {
    assert.equal(t.get(i), i);
  }
  for (let i = 500; i < 1000; i++) {
    assert.equal(t.get(i), i);
  }
});

test('rebuild keeps the subtree height near the alpha weight bound', () => {
  const t = new ScapegoatTree(0.6);
  // Insert ascending keys with a low alpha to force frequent rebuilds.
  for (let i = 0; i < 64; i++) {
    t.insert(i, i);
  }
  assert.equal(t.length, 64);
  // Rebuilds only happen when the height bound is exceeded, so the tree is
  // not necessarily perfectly balanced after every insert. It must, however,
  // stay within the scapegoat height bound of log(maxSize)/log(1/alpha).
  const bound = Math.log(t.maxSize) / Math.log(1 / 0.6);
  assert.ok(t.height() <= bound, `height ${t.height()} exceeded bound ${bound}`);
});

test('Node is exported and shaped as documented', () => {
  const n = new Node('k', 'v');
  assert.equal(n.key, 'k');
  assert.equal(n.value, 'v');
  assert.equal(n.left, null);
  assert.equal(n.right, null);
});

test('keys of mixed types are ordered by the < and > operators', () => {
  const t = new ScapegoatTree();
  t.insert('b', 2);
  t.insert('a', 1);
  t.insert('c', 3);
  assert.deepEqual(t.keys(), ['a', 'b', 'c']);
  assert.equal(t.get('b'), 2);
});
