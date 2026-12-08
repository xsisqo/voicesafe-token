import { expect } from "chai";
import { inspectBytecode, standardSolidityMetadata, collectRecordedSnapshotEvidence, requireRecordedSnapshotEvidence, corroborateHistoricalReceipt } from "../scripts/bytecode-diagnostics.js";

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

describe("Recorded snapshot evidence", function () {
  const valid = {
    localRuntime: "0x6000",
    readRuntime: async () => "0x6000",
    readMetadata: async () => true,
    readCanonicalReceipt: async () => true,
    readFinalizedSnapshot: async () => true
  };
  it("checks canonical identities after runtime and metadata reads settle", async function () {
    let runtimeRead = false, metadataRead = false;
    const evidence = await collectRecordedSnapshotEvidence({
      ...valid,
      readRuntime: async () => { runtimeRead = true; return "0x6000"; },
      readMetadata: async () => { metadataRead = true; return true; },
      readCanonicalReceipt: async () => runtimeRead && metadataRead,
      readFinalizedSnapshot: async () => runtimeRead && metadataRead
    });
    expect(() => requireRecordedSnapshotEvidence(true, evidence)).not.to.throw();
  });
  it("accepts only fully matching evidence", async function () {
    const evidence = await collectRecordedSnapshotEvidence(valid);
    expect(() => requireRecordedSnapshotEvidence(true, evidence)).not.to.throw();
    expect(() => requireRecordedSnapshotEvidence(false, evidence)).to.throw("exact creation=false");
  });
  it("retains runtime and metadata diagnostics if historical history is pruned", async function () {
    const evidence = await collectRecordedSnapshotEvidence({
      ...valid, readCanonicalReceipt: async () => { throw new Error("pruned history"); }
    });
    expect(evidence.runtimeStatus).to.equal("match");
    expect(evidence.metadataStatus).to.equal("match");
    expect(evidence.canonicalReceiptStatus).to.equal("unavailable");
    expect(() => requireRecordedSnapshotEvidence(true, evidence)).to.throw("canonical receipt=unavailable");
  });
  it("fails closed on runtime or metadata errors and changed finalized snapshot", async function () {
    const evidence = await collectRecordedSnapshotEvidence({
      ...valid, readRuntime: async () => "0x6001", readMetadata: async () => { throw new Error("unavailable"); },
      readFinalizedSnapshot: async () => false
    });
    expect(evidence.runtimeStatus).to.equal("mismatch");
    expect(evidence.metadataStatus).to.equal("unavailable");
    expect(evidence.finalizedSnapshotStatus).to.equal("mismatch");
    expect(() => requireRecordedSnapshotEvidence(true, evidence)).to.throw("runtime=mismatch");
  });
  it("rejects malformed or unavailable runtime even when other reads match", async function () {
    const evidence = await collectRecordedSnapshotEvidence({...valid, readRuntime: async () => "0x"});
    expect(evidence.runtimeStatus).to.equal("unavailable");
    expect(() => requireRecordedSnapshotEvidence(true, evidence)).to.throw("runtime=unavailable");
  });
});

describe("Standard Solidity metadata diagnostic", function () {
  const digest = "ab".repeat(32);
  const trailer = "a2646970667358221220" + digest + "64736f6c634300081c0033";
  it("extracts the original metadata multihash and compiler version without claiming provenance", function () {
    expect(standardSolidityMetadata("0x6000" + trailer)).to.deep.equal({
      ipfsMultihashHex: "1220" + digest, solcVersion: "0.8.28"
    });
    const diagnostic = inspectBytecode("0x6000" + trailer, "0x6000" + trailer.replace(digest, "cd".repeat(32)));
    expect(diagnostic.exactMatch).to.equal(false);
    expect(diagnostic.chainMetadata?.ipfsMultihashHex).not.to.equal(diagnostic.localMetadata?.ipfsMultihashHex);
  });
  it("does not interpret arbitrary or truncated trailers as standard metadata", function () {
    expect(standardSolidityMetadata("0x6000" + trailer.slice(0, -2))).to.equal(undefined);
    expect(standardSolidityMetadata("0x6000" + trailer.replace("1220", "1221"))).to.equal(undefined);
    expect(standardSolidityMetadata("0x" + trailer)).to.equal(undefined);
  });
});

describe("Independent historical receipt corroboration", function () {
  const blockHash = "0x" + "ab".repeat(32);
  const transactionHash = "0x" + "cd".repeat(32);
  const block = { number: 42, hash: blockHash, transactions: [transactionHash] };
  const input = {
    blockNumber: 42, blockHash, transactionHash,
    readChainId: async () => 84532n,
    readFinalizedNumber: async () => 43,
    readBlock: async () => block
  };
  it("matches the same finalized block and transaction membership", async function () {
    expect(await corroborateHistoricalReceipt(input)).to.equal("match");
  });
  it("rejects a wrong chain without reading historical data", async function () {
    let read = false;
    expect(await corroborateHistoricalReceipt({...input, readChainId: async () => 8453n,
      readBlock: async () => { read = true; return block; }})).to.equal("mismatch");
    expect(read).to.equal(false);
  });
  it("does not accept an unfinalized block", async function () {
    expect(await corroborateHistoricalReceipt({...input, readFinalizedNumber: async () => 41})).to.equal("unavailable");
  });
  it("rejects inconsistent block hashes or numbers", async function () {
    expect(await corroborateHistoricalReceipt({...input, readBlock: async () => ({...block, hash: transactionHash})})).to.equal("mismatch");
    expect(await corroborateHistoricalReceipt({...input, readBlock: async () => ({...block, number: 41})})).to.equal("mismatch");
  });
  it("rejects a block omitting the deployment transaction", async function () {
    expect(await corroborateHistoricalReceipt({...input, readBlock: async () => ({...block, transactions: []})})).to.equal("mismatch");
  });
  it("preserves unavailable evidence and cannot override the primary gate", async function () {
    expect(await corroborateHistoricalReceipt({...input, readBlock: async () => null})).to.equal("unavailable");
    expect(await corroborateHistoricalReceipt({...input, readBlock: async () => { throw Error("pruned"); }})).to.equal("unavailable");
    const evidence = await collectRecordedSnapshotEvidence({
      localRuntime:"0x6000", readRuntime:async()=>"0x6000",readMetadata:async()=>true,
      readCanonicalReceipt:async()=>{throw Error("pruned");},readFinalizedSnapshot:async()=>true
    });
    expect(await corroborateHistoricalReceipt(input)).to.equal("match");
    expect(() => requireRecordedSnapshotEvidence(true,evidence)).to.throw("canonical receipt=unavailable");
  });
});
