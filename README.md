# ts-scapegoat-tree

A self-balancing binary search tree that rebuilds subtrees when the height exceeds a configurable logarithmic bound.

```js
import { ScapegoatTree } from './src/index.js';

const tree = new ScapegoatTree(); // alpha defaults to 0.75

tree.insert(5, 'five');
tree.insert(3, 'three');
tree.insert(7, 'seven');

tree.get(3);      // 'three'
tree.has(4);      // false
tree.keys();      // [3, 5, 7]
tree.entries();   // [{key:3,value:'three'}, {key:5,value:'five'}, {key:7,value:'seven'}]

tree.delete(5);   // true
tree.length;      // 2
```

## Why this exists

An ordinary unbalanced binary search tree degrades to O(n) lookups when keys arrive in sorted order. A scapegoat tree avoids that by keeping a height bound of `log_{1/alpha}(maxSize)` and, when an insert breaks the bound, rebuilding the shallowest ancestor that is weight-unbalanced. The trade-off is that a single insert can occasionally cost O(n) for the rebuild, in exchange for amortized O(log n) inserts, O(log n) lookups, and no per-node balance metadata. There are no rotations and no colour bits; the tree stores only keys, values, and two child pointers.

## API

The package exports two names:

- `ScapegoatTree` — the tree. Constructor `new ScapegoatTree(alpha = 0.75)`. Methods: `insert(key, value)`, `get(key)`, `has(key)`, `delete(key)`, `entries()`, `keys()`, `values()`, `clear()`, `height()`. Properties: `alpha`, `root`, `size`, `maxSize`, and a `length` getter.
- `Node` — the node class, with fields `key`, `value`, `left`, `right`. Exported so callers can inspect structure; the tree never hands out mutable node handles through its public methods.

`alpha` must lie strictly between 0.5 and 1. Values near 0.5 keep the tree flat but rebuild often; values near 1 rebuild rarely but allow deeper trees.

## The awkward edge

Keys are compared with the `<` and `>` operators, so the tree inherits JavaScript's ordering rules. That works fine for numbers and strings, but mixing types in one tree (for example `1` and `'1'`) produces an order that is technically consistent but rarely what you want, and `NaN` as a key will never compare equal to itself, so an insert of `NaN` is always treated as a new key and a lookup of `NaN` always misses. Keep keys to a single comparable type.

Deletion does not itself trigger a rebuild. The tree stays within the height bound because the next insert that would violate it rebalances, but immediately after many deletions the height may sit above `log_{1/alpha}(size)` while remaining below `log_{1/alpha}(maxSize)`. This matches the classic scapegoat presentation and keeps deletion O(log n).

## Tests

```
node --test
```
