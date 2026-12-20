/**
 * A LIFO stack of open modal layers (ADR-0010 §1).
 *
 * The announcer owns the live regions; a modal `<dialog>` makes everything
 * outside it inert to assistive technology, so both regions are relocated into
 * the **topmost** dialog while one is open. This stack is the ordering fact on
 * its own: no DOM, no runes, node-testable, and `push` of the current top is a
 * no-op so a parent dialog re-following itself cannot corrupt the order.
 */
export class LayerStack<T> {
  readonly #items: T[] = [];

  /** Push a layer; a repeat push of the current top is ignored. */
  push(item: T): void {
    if (this.#items.length > 0 && this.#items[this.#items.length - 1] === item) return;
    this.#items.push(item);
  }

  /** The topmost layer, or `null` when the stack is empty. */
  current(): T | null {
    return this.#items.length > 0 ? (this.#items[this.#items.length - 1] ?? null) : null;
  }

  /** Delete the item wherever it is; returns the new top (or `null`). */
  remove(item: T): T | null {
    const index = this.#items.lastIndexOf(item);
    if (index !== -1) this.#items.splice(index, 1);
    return this.current();
  }

  clear(): void {
    this.#items.length = 0;
  }
}
