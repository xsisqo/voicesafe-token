import { expect } from "chai";
import { inspectBytecode } from "../scripts/bytecode-diagnostics.js";

describe("Read-only bytecode diagnostics", function () {
  it("reports exact equality", function () {
    const x = inspectBytecode("0x6000", "0x6000");
    expect(x.exactMatch).to.equal(true);
    expect(x.commonPrefixBytes).to.equal(2);
    expect(x.plausibleTrailerOnlyDifference).to.equal(false);
  });

  it("reports a plausible metadata-only difference without accepting it", function () {
    const x = inspectBytecode("0x6000a16161010004", "0x6000a16161020004");
    expect(x.exactMatch).to.equal(false);
    expect(x.plausibleTrailerOnlyDifference).to.equal(true);
    expect(x.chainHash).not.to.equal(x.localHash);
  });

  it("reports executable byte differences even when trailers look plausible", function () {
    const x = inspectBytecode("0x6000a16161010004", "0x6001a16161010004");
    expect(x.exactMatch).to.equal(false);
    expect(x.plausibleTrailerOnlyDifference).to.equal(false);
    expect(x.commonPrefixBytes).to.equal(1);
  });

  it("does not infer metadata equivalence from invalid lengths or unequal prefixes", function () {
    expect(inspectBytecode("0x6000a1616101ffff", "0x6000a16161020004").plausibleTrailerOnlyDifference).to.equal(false);
    expect(inspectBytecode("0x6000", "0x600000").exactMatch).to.equal(false);
  });

  it("rejects empty or malformed bytecode", function () {
    expect(() => inspectBytecode("0x", "0x6000")).to.throw();
    expect(() => inspectBytecode("0xzz", "0x6000")).to.throw();
  });
});
