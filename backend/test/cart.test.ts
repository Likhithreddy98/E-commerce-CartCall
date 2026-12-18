import test from "node:test";
import assert from "node:assert/strict";
import { useCart } from "../../frontend/src/store/cart.js";

test("cart combines repeated adds, caps quantities and removes lines", () => {
  const { addItem, setQty } = useCart.getState();
  addItem("a");
  addItem("a", 100);
  assert.deepEqual(useCart.getState().items, [{ productId: "a", quantity: 99 }]);
  setQty("a", 0);
  assert.deepEqual(useCart.getState().items, []);
});
