import { describe, expect, it } from "vitest";
import { LayerStack } from "$lib/a11y/layer-stack";

describe("LayerStack", () => {
  it("is a LIFO stack: the newest layer is current and a repeat push is a no-op", () => {
    const stack = new LayerStack<string>();
    stack.push("pack");
    stack.push("card");
    stack.push("card");
    expect(stack.current()).toBe("card");
    expect(stack.remove("card")).toBe("pack");
    expect(stack.remove("pack")).toBeNull();
    expect(stack.remove("card")).toBeNull();
  });

  it("removes an item wherever it sits, not only at the top", () => {
    const stack = new LayerStack<string>();
    stack.push("pack");
    stack.push("card");
    stack.push("reset");
    expect(stack.remove("card")).toBe("reset");
    expect(stack.current()).toBe("reset");
  });

  it("clears every layer", () => {
    const stack = new LayerStack<string>();
    stack.push("a");
    stack.push("b");
    stack.clear();
    expect(stack.current()).toBeNull();
  });
});
