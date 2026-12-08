import assert from "node:assert/strict";
import { describe, it } from "mocha";
import { validateMainnetFeeBudget } from "../scripts/mainnet-fee-budget.js";

describe("Mainnet fee budget", () => {
  const input = { execution: 100n, l1Data: 20n, operator: 5n, balance: 200n, approvedMaximum: 200n };
  it("includes all fee components and margin", () => assert.equal(validateMainnetFeeBudget(input), 150n));
  it("rejects insufficient balance", () => assert.throws(() => validateMainnetFeeBudget({...input, balance: 149n})));
  it("rejects exceeding approved cap", () => assert.throws(() => validateMainnetFeeBudget({...input, approvedMaximum: 149n})));
  it("rejects negative components", () => assert.throws(() => validateMainnetFeeBudget({...input, l1Data: -1n})));
  it("rounds the margin upward", () => assert.equal(validateMainnetFeeBudget({...input, execution: 101n}), 152n));
});
