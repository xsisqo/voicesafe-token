# VSAFE release preparation — engineering draft, not an offer

Status: unapproved working document. No launch date, price, exchange listing, fundraising target, buyer entitlement, or liquidity commitment is established. This document must not be used as promotional material or as a statutory white paper.

## Verified contract properties

VoiceSafe Token (VSAFE), ERC-20, 18 decimals, initial supply 100,000,000. The constructor allocates the entire supply to the deployment account. There is no externally exposed mint function, owner role, upgrade proxy, enforced allocation, vesting or redemption mechanism in the token contract. Base mainnet is the intended network (8453), not a claim of deployment. A dedicated treasury custody arrangement and distribution plan must be independently reviewed before approval of the initial holder.

## Illustrative allocation for discussion only

| Category | Tokens | Share |
| --- | ---: | ---: |
| Ecosystem and service incentives | 35,000,000 | 35% |
| Treasury / product development | 25,000,000 | 25% |
| Founders and team | 20,000,000 | 20% |
| Future liquidity reserve | 10,000,000 | 10% |
| Community and partnerships | 10,000,000 | 10% |
| Total | 100,000,000 | 100% |

These are hypothetical accounting categories, not current balances or an approved distribution. No allocation is reserved for immediate public sale. No vesting is currently enforced. Evaluate separately audited custody/vesting mechanisms and documented transfer controls, public wallet attribution, treasury policy and conflict-of-interest disclosure. Consider a 12-month cliff and 36-month subsequent vesting for the team only as a review option, not a commitment. Unallocated treasury balances and liquidity reserves are not interchangeable with circulating supply. Do not equate fully diluted valuation with cash proceeds.

## White-paper inputs and review checklist

- Identify issuer, offeror, responsible legal entity, management, beneficial ownership, jurisdictions and applicable regulatory classification; all unresolved.
- Describe VoiceSafe product and its independently verifiable status. Potential utility: optional service credits or rewards; neither is implemented or a contractual entitlement. Existing service access should not depend on token speculation.
- Specify rights and obligations, transferability, limitations, absence of guaranteed return, governance and redemption terms. Avoid asserting equity, revenue rights, fixed exchange value or any price expectation.
- Describe fixed-supply contract, Base architecture, dependency versions, contract address once verified, security audit status, custody, concentration, supply schedule, finality and incident response.
- Disclose market, liquidity, loss, technology, key compromise, regulatory, operational, concentration and conflicts risks, plus environmental disclosures applicable to the network.
- Leave offering/admission details, dates, terms, pricing, funds usage, expenses and target jurisdictions unresolved until approved.
- Review applicable EU MiCA scope and requirements, including Articles 4–9 and Annex I where applicable; obtain qualified Slovak/EU advice before an offer, trading admission, public promotion or accepting funds. Do not assume a DEX or small offer creates an exemption. Official references: https://eur-lex.europa.eu/eli/reg/2023/1114/oj/eng and https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mica/disclosure-items-crypto-asset-white-paper . Confirm current rules and the competent authority before release.

## Trading integration proposal (no transactions)

1. Complete local tests, independent contract and tooling review, explicit deployment approval, canonical receipt and explorer verification.
2. Build an informational VoiceSafe page showing verified chain and address, contract metadata, supply and documented allocation status. Disable buy/sell links until release approval. Never request seed phrases or private keys.
3. Prototype wallet connection and read-only balances on testnet; verify network/address, token decimals and quote asset against trusted configuration. Keep transaction functions disabled for production.
4. Evaluate independent DEX integrations in test environments: quote validity, minimum output, slippage, price impact, deadlines, token allowance scope, MEV exposure, failure handling and accessibility. No automatic swaps, artificial trading volume or price support.
5. Separately approve venue, custody, liquidity source, amounts, risk limits, LP controls, accounting, disclosures and legal status. Never use treasury funds or create a mainnet pool automatically.
6. Only after separately authorized launch, confirm actual pool, independent explorer/market-data index and monitoring. Never promise listing, price, volume or guaranteed exit.

## Release evidence (all require explicit verification)

- Passing CI for the exact release commit, reproducible build and independent audit.
- Approved deployment account, fee budget, exact unsigned transaction and recovery procedure; no production broadcast until explicitly authorized.
- Canonical finalized receipt, verified source and runtime bytecode, fixed supply check.
- Approved custody/distribution plan and legal classification; required documentation, notifications and disclosures.
- Separate trading/liquidity authorization and test evidence. Public sale is a distinct release decision.

No production secrets, signed transactions, approvals or funds belong in this repository.

## Dependency remediation evidence — 2026-12-08

The non-forced candidate run [48002016458](https://github.com/xsisqo/voicesafe-token/actions/runs/48002016458) produced an artifact whose baseline merge tree equals head `5a91d19`. Compilation, type checking, tests and exact creation/runtime SHA-256 comparisons passed. Its overall audit still failed: 35 -> 24 reported vulnerable package entries (critical 1 -> 0; high 22 -> 19), including a new transitive high-severity network-helpers finding. The broad candidate upgrades Hardhat 3.9.1 to 3.24.0 and changes numerous packages; it is not applied wholesale.

The first focused lockfile patch selects only the compatible candidate entries for cross-spawn 7.1.2, brace-expansion 2.1.8 and 1.1.22, and js-yaml 4.3.3, retaining existing dependency ranges and the compiler/toolchain versions. Fresh CI and audit must confirm this exact subset. The CI gate additionally pins both default-build artifact fingerprints from the baseline evidence; any change must be independently reviewed, not waived. These fingerprints do not establish correspondence to the historical Sepolia deployment.

Remaining high-severity findings (including pinned dependencies, transport and validation libraries) require further remediation and independent assessment. Do not use the proposed npm forced downgrade to Hardhat 2.x or bypass the audit. No production signing, broadcast, liquidity or sale authorization.

On 2026-12-08 the exact focused patch head `2f1b88b` passed [CI and pinned bytecode checks](https://github.com/xsisqo/voicesafe-token/actions/runs/48011045919) and [Base fee smoke](https://github.com/xsisqo/voicesafe-token/actions/runs/48011045725). The [dependency audit](https://github.com/xsisqo/voicesafe-token/actions/runs/48011045733) remains red: 32 findings (8 low, 4 moderate, 20 high, 0 critical). The second [candidate](https://github.com/xsisqo/voicesafe-token/actions/runs/48011045717) still reports 24 findings, and exact bytecode and tests pass in the disposable candidate; it is not applied. The audit reports no fix available for the ws advisory in the current dependency resolution. Do not equate absence of critical findings with safety.

## Historical testnet provenance diagnostics

The [recorded Sepolia check](https://github.com/xsisqo/voicesafe-token/actions/runs/48011045722) still fails exact creation bytecode equality. The diagnostic now reports creation and runtime lengths, hashes and common prefix lengths, plus a heuristic for a plausible CBOR trailer-only difference and the finalized token metadata/supply result, without stopping immediately at the first creation mismatch. This is diagnostic information only; a matching prefix, plausible metadata trailer or matching supply does not establish source identity, and the smoke remains failing unless both complete bytecodes and metadata match. No historical records or compiler settings changed. Recover the actual historical build inputs and compare exact bytes before clearing the provenance finding. No testnet or production transactions are submitted by this diagnostic.

### Additional historical RPC evidence — 2026-12-08

The exact head `9da3a3e` passed [CI](https://github.com/xsisqo/voicesafe-token/actions/runs/48031879569) (123 tests) and [live Base fee smoke](https://github.com/xsisqo/voicesafe-token/actions/runs/48031879494); [dependency audit](https://github.com/xsisqo/voicesafe-token/actions/runs/48031879597) remains 32 entries (20 high, no critical), and the disposable [candidate](https://github.com/xsisqo/voicesafe-token/actions/runs/48031879543) still fails audit despite passing exact bytecode and tests. No broad dependency update is applied.

If the primary Base Sepolia RPC cannot return the historical receipt block, the read-only smoke now tries the fixed public PublicNode Sepolia RPC (https://base-sepolia-rpc.publicnode.com) to independently corroborate the chain ID, finalized height, exact block number/hash and inclusion of the recorded creation transaction. A mismatch or unavailable result remains explicit. This is diagnostic only: a secondary match cannot override the existing exact-bytecode and primary canonical snapshot gate. The endpoint is a best-effort public read, not a guarantee of archival access; no credentials or paid service are used. See https://base.publicnode.com/ for provider information. Six additional local test cases cover this logic. Fresh CI and live evidence are required before claiming that the alternate endpoint resolves historical data availability.

### Local artifact and compiler separation — 2026-12-08

Exact head `d45f8f5` passed [CI](https://github.com/xsisqo/voicesafe-token/actions/runs/48047963980) (129 tests) and [live fee smoke](https://github.com/xsisqo/voicesafe-token/actions/runs/48047964049). [Recorded Sepolia smoke](https://github.com/xsisqo/voicesafe-token/actions/runs/48047963953) confirms the second public RPC also could not corroborate the historical block; neither exact bytecode mismatch nor missing archival evidence is resolved. [Dependency audit](https://github.com/xsisqo/voicesafe-token/actions/runs/48047964016) remains failing (32, including 20 high); [candidate](https://github.com/xsisqo/voicesafe-token/actions/runs/48047963902) remains failing (24, including 19 high). No candidate applied.

The mainnet local entry points now enforce both independently pinned default-build bytecode fingerprints, with regression cases covering missing and changed fields, including metadata changes. Signing no longer launches a compiler; Hardhat rejects a loaded production signing key. A separately built keyless reviewed artifact is required. This is defense in depth, not a sandbox against malicious installed dependencies, an external audit, or proof of historical provenance. The compiler guard intentionally also stops unrelated Hardhat commands if the mainnet key is present. No deployment, signature with a production key, spend, liquidity or sale authorization.

## Final balance and network recheck — 2026-12-08

Exact head `6824851` passed [CI](https://github.com/xsisqo/voicesafe-token/actions/runs/48097038795) (171 tests and pinned creation/runtime bytes) and [live fee smoke](https://github.com/xsisqo/voicesafe-token/actions/runs/48097038848). [Audit](https://github.com/xsisqo/voicesafe-token/actions/runs/48097039009) remains at 32 entries (20 high, no critical); the [candidate](https://github.com/xsisqo/voicesafe-token/actions/runs/48097038810) remains failing (24 entries, 19 high). [Historical Sepolia](https://github.com/xsisqo/voicesafe-token/actions/runs/48097038833) remains failing exact bytecode and both public RPCs lack canonical historical evidence.

The read-only checker and sign-only workflow now recheck both latest and pending balances against the freshly calculated buffered fee budget, recheck chain identity, and validate plan expiry after asynchronous reads. Sign-only repeats the check after exclusive reservation and leaves the reservation intact if any check fails. A balance above the buffered quote but below the approved cap is permitted; neither the cap nor a snapshot guarantees future affordability. No atomic RPC snapshot, state reservation, authenticated fee oracle, or broadcast is implied. Six new regression cases and the existing offline rehearsal exercise the returned live budget. Fresh CI is required; no production key, signature, transaction or spend used.


## Complete quote refresh after signing reservation — 2026-12-08

Exact head `7c7c162` passed [CI](https://github.com/xsisqo/voicesafe-token/actions/runs/48110377441) (177 tests and pinned creation/runtime bytes) and [live fee smoke](https://github.com/xsisqo/voicesafe-token/actions/runs/48110377232). [Dependency audit](https://github.com/xsisqo/voicesafe-token/actions/runs/48110377285) remains failing (32 entries, 20 high, no critical); [candidate](https://github.com/xsisqo/voicesafe-token/actions/runs/48110377348) and [historical Sepolia](https://github.com/xsisqo/voicesafe-token/actions/runs/48110377091) remain failing.

The previous signing reservation rechecked account/balance and expiration, but did not obtain a new complete fee quote. Both read-only check and sign-only now use a shared fresh-plan validator. Sign-only runs it before and after the exclusive reservation, preserving the approved unsigned hash and fee cap while rejecting a changed gas requirement, EIP-1559 fee data, oracle failure or unaffordable quote. Reservation remains on failure. Six offline regression cases cover the refresh; new CI is required. The additional RPC calls can increase latency; the result remains advisory, not a guarantee of affordability or an atomic snapshot. No production signature, broadcast or spend is authorized.


## Independent local RPC reads — 2026-12-08

Exact head `47b149a` passed [CI](https://github.com/xsisqo/voicesafe-token/actions/runs/48123390337) (183 tests and pinned bytecode) and [live Base fees](https://github.com/xsisqo/voicesafe-token/actions/runs/48123389695). [Dependency audit](https://github.com/xsisqo/voicesafe-token/actions/runs/48123389698) remains failing (32 entries, 20 high, no critical); [candidate](https://github.com/xsisqo/voicesafe-token/actions/runs/48123389748) still fails (24 entries, 19 high), despite passing tests and bytecode checks. [Historical Sepolia](https://github.com/xsisqo/voicesafe-token/actions/runs/48123389727) remains failing.

The ethers provider normally caches identical low-level requests briefly, which can undermine explicit balance, nonce and canonical block rechecks. All mainnet preparation, signing, recovery and verification RPC clients and both live smoke clients now use the shared provider factory with `cacheTimeout: -1`. The secondary Sepolia client retains its non-batched request configuration. A loopback-only JSON-RPC regression test exercises concurrent duplicate balance reads and sequential nonce reads. This intentionally increases request volume; the server or proxy can still cache responses, and independent local reads do not guarantee an atomic snapshot, finality or authenticated RPC evidence. Fresh CI and smoke evidence are required. No contract, supply, lockfile, release approval or historical deployment record changes.
