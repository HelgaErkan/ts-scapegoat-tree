const DEFAULT_ALPHA = 0.75;

/**
 * A node in the ScapegoatTree.
 * Exported so callers can inspect the tree structure without relying on
 * private fields. The tree never exposes nodes as mutable handles; they are
 * returned only through read-only traversal helpers.
 */
export class Node {
  constructor(key, value) {
    this.key = key;
    this.value = value;
    this.left = null;
    this.right = null;
  }
}

/**
 * Self-balancing binary search tree that rebuilds subtrees when the height
 * exceeds a configurable logarithmic bound.
 *
 * The tree stores unique keys. Inserting an existing key replaces the value
 * (like a Map) rather than creating a duplicate. This is the interpretation
 * chosen for this library: a scapegoat tree is a dictionary, and duplicate
 * keys would make the size bookkeeping ambiguous.
 *
 * `alpha` must be in (0.5, 1). Values close to 0.5 keep the tree very flat
 * but rebuild often; values close to 1 rebuild rarely but allow deeper
 * trees. The default 0.75 is the usual textbook compromise.
 */
export class ScapegoatTree {
  /**
   * @param {number} [alpha=0.75] balance factor in (0.5, 1)
   */
  constructor(alpha = DEFAULT_ALPHA) {
    if (typeof alpha !== 'number' || Number.isNaN(alpha)) {
      throw new TypeError('alpha must be a number');
    }
    if (alpha <= 0.5 || alpha >= 1) {
      throw new RangeError('alpha must be in (0.5, 1)');
    }
    this.alpha = alpha;
    this.root = null;
    this.size = 0;
    // maxSize tracks the largest size since the last full rebuild. It is the
    // quantity used by the scapegoat height bound, not the current size.
    this.maxSize = 0;
  }

  /**
   * Number of entries currently stored.
   * @returns {number}
   */
  get length() {
    return this.size;
  }

  /**
   * Insert or replace a key. Returns true if a new key was added, false if
   * an existing key was overwritten.
   *
   * @param {*} key
   * @param {*} value
   * @returns {boolean}
   */
  insert(key, value) {
    if (this.root === null) {
      this.root = new Node(key, value);
      this.size = 1;
      this.maxSize = 1;
      return true;
    }

    // Walk down, recording the path so we can find a scapegoat on the way
    // back up. We do not recurse: deep trees are exactly what this structure
    // is meant to avoid, and recursion would risk a stack overflow while
    // correcting one.
    const path = [];
    let current = this.root;
    let added = false;

    for (;;) {
      path.push(current);
      if (key < current.key) {
        if (current.left === null) {
          current.left = new Node(key, value);
          added = true;
          break;
        }
        current = current.left;
      } else if (key > current.key) {
        if (current.right === null) {
          current.right = new Node(key, value);
          added = true;
          break;
        }
        current = current.right;
      } else {
        current.value = value;
        break;
      }
    }

    if (!added) {
      return false;
    }

    this.size += 1;
    if (this.size > this.maxSize) {
      this.maxSize = this.size;
    }

    // The depth of the new node is path.length. The height bound is
    // log_{1/alpha}(maxSize), so a violation is depth > log(maxSize)/log(1/alpha).
    const depth = path.length;
    const bound = Math.log(this.maxSize) / Math.log(1 / this.alpha);
    if (depth > bound) {
      this._rebuildFromPath(path);
    }

    return true;
  }

  /**
   * Look up a key.
   * @param {*} key
   * @returns {*} the stored value, or undefined if absent
   */
  get(key) {
    let current = this.root;
    while (current !== null) {
      if (key < current.key) {
        current = current.left;
      } else if (key > current.key) {
        current = current.right;
      } else {
        return current.value;
      }
    }
    return undefined;
  }

  /**
   * @param {*} key
   * @returns {boolean}
   */
  has(key) {
    let current = this.root;
    while (current !== null) {
      if (key < current.key) {
        current = current.left;
      } else if (key > current.key) {
        current = current.right;
      } else {
        return true;
      }
    }
    return false;
  }

  /**
   * Remove a key. Returns true if the key was present.
   *
   * Removal does not trigger a rebuild on its own; the next insert that
   * violates the height bound is what rebalances. This keeps deletion O(log n)
   * in the common case and matches the classic scapegoat presentation.
   *
   * @param {*} key
   * @returns {boolean}
   */
  delete(key) {
    if (this.root === null) {
      return false;
    }

    const path = [];
    let current = this.root;
    let found = false;

    while (current !== null) {
      path.push(current);
      if (key < current.key) {
        current = current.left;
      } else if (key > current.key) {
        current = current.right;
      } else {
        found = true;
        break;
      }
    }

    if (!found) {
      return false;
    }

    const target = path[path.length - 1];

    if (target.left === null || target.right === null) {
      // At most one child: splice it out.
      const child = target.left !== null ? target.left : target.right;
      this._replaceChild(path, child);
    } else {
      // Two children: replace with the in-order successor, then delete the
      // successor from the right subtree.
      const successorPath = [target];
      let successor = target.right;
      while (successor.left !== null) {
        successorPath.push(successor);
        successor = successor.left;
      }
      target.key = successor.key;
      target.value = successor.value;
      const replacement = successor.right;
      const parent = successorPath[successorPath.length - 1];
      if (parent.left === successor) {
        parent.left = replacement;
      } else {
        parent.right = replacement;
      }
    }

    this.size -= 1;
    if (this.size === 0) {
      this.root = null;
    }
    return true;
  }

  /**
   * In-order traversal. Returns an array of {key, value} pairs.
   * @returns {Array<{key: *, value: *}>}
   */
  entries() {
    const out = [];
    const stack = [];
    let current = this.root;
    while (stack.length > 0 || current !== null) {
      while (current !== null) {
        stack.push(current);
        current = current.left;
      }
      current = stack.pop();
      out.push({ key: current.key, value: current.value });
      current = current.right;
    }
    return out;
  }

  /**
   * @returns {Array<*>} keys in ascending order
   */
  keys() {
    return this.entries().map((e) => e.key);
  }

  /**
   * @returns {Array<*>} values in key order
   */
  values() {
    return this.entries().map((e) => e.value);
  }

  /**
   * Remove every entry.
   */
  clear() {
    this.root = null;
    this.size = 0;
    this.maxSize = 0;
  }

  /**
   * Current height of the tree (number of edges on the longest root-to-leaf
   * path). An empty tree has height -1 by convention; a single node has 0.
   * @returns {number}
   */
  height() {
    if (this.root === null) {
      return -1;
    }
    let h = 0;
    const stack = [{ node: this.root, depth: 0 }];
    while (stack.length > 0) {
      const { node, depth } = stack.pop();
      if (depth > h) {
        h = depth;
      }
      if (node.left !== null) {
        stack.push({ node: node.left, depth: depth + 1 });
      }
      if (node.right !== null) {
        stack.push({ node: node.right, depth: depth + 1 });
      }
    }
    return h;
  }

  /**
   * Rebuild the subtree rooted at the shallowest ancestor on `path` whose
   * size violates the alpha weight balance. If no ancestor is a scapegoat,
   * rebuild from the root as a fallback; this keeps the tree bounded even in
   * the corner case where the height bound was tripped by a path whose
   * ancestors all happen to be balanced according to the size test.
   * @private
   */
  _rebuildFromPath(path) {
    // path is ordered root -> new node. Walk from the new node upward and
    // find the shallowest ancestor that is unbalanced relative to its own size.
    let scapegoatIndex = -1;
    for (let i = 0; i < path.length; i++) {
      const node = path[i];
      const nodeSize = this._subtreeSize(node);
      const leftSize = node.left === null ? 0 : this._subtreeSize(node.left);
      const rightSize = node.right === null ? 0 : this._subtreeSize(node.right);
      const maxChild = Math.max(leftSize, rightSize);
      if (maxChild > this.alpha * nodeSize) {
        scapegoatIndex = i;
        break;
      }
    }

    if (scapegoatIndex === -1) {
      // Fall back to rebuilding from the root. This can happen when the
      // height bound is tight but no single ancestor is weight-unbalanced.
      this.root = this._rebuild(this.root);
      return;
    }

    const scapegoat = path[scapegoatIndex];
    const rebuilt = this._rebuild(scapegoat);
    if (scapegoatIndex === 0) {
      this.root = rebuilt;
    } else {
      const parent = path[scapegoatIndex - 1];
      if (parent.left === scapegoat) {
        parent.left = rebuilt;
      } else {
        parent.right = rebuilt;
      }
    }
  }

  /**
   * @private
   * @param {Node|null} node
   * @returns {number}
   */
  _subtreeSize(node) {
    if (node === null) {
      return 0;
    }
    let count = 0;
    const stack = [node];
    while (stack.length > 0) {
      const n = stack.pop();
      count += 1;
      if (n.left !== null) stack.push(n.left);
      if (n.right !== null) stack.push(n.right);
    }
    return count;
  }

  /**
   * Replace the child slot of `path[path.length - 2]` that points at
   * `path[path.length - 1]` with `child`. If the removed node was the root,
   * update `this.root`.
   * @private
   */
  _replaceChild(path, child) {
    const target = path[path.length - 1];
    if (path.length === 1) {
      this.root = child;
      return;
    }
    const parent = path[path.length - 2];
    if (parent.left === target) {
      parent.left = child;
    } else {
      parent.right = child;
    }
  }

  /**
   * Flatten a subtree into sorted order and rebuild it perfectly balanced.
   * @private
   * @param {Node} node
   * @returns {Node|null}
   */
  _rebuild(node) {
    if (node === null) {
      return null;
    }
    const nodes = [];
    const stack = [];
    let current = node;
    while (stack.length > 0 || current !== null) {
      while (current !== null) {
        stack.push(current);
        current = current.left;
      }
      current = stack.pop();
      nodes.push(current);
      current = current.right;
    }
    return this._buildBalanced(nodes, 0, nodes.length - 1);
  }

  /**
   * @private
   * @param {Node[]} nodes sorted by key
   * @param {number} lo
   * @param {number} hi
   * @returns {Node|null}
   */
  _buildBalanced(nodes, lo, hi) {
    if (lo > hi) {
      return null;
    }
    const mid = (lo + hi) >> 1;
    const node = nodes[mid];
    node.left = this._buildBalanced(nodes, lo, mid - 1);
    node.right = this._buildBalanced(nodes, mid + 1, hi);
    return node;
  }
}
