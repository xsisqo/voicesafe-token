# VoiceSafe Token

Production-oriented Hardhat project for the fixed-supply VoiceSafe Token (`VSAFE`) ERC-20 contract.

## Token specification

| Property | Value |
| --- | --- |
| Name | VoiceSafe Token |
| Symbol | VSAFE |
| Decimals | 18 |
| Initial and maximum supply | 100,000,000 VSAFE |
| Initial holder | Deployment account |
| Network configuration | Base Sepolia (chain ID `84532`) |

The constructor mints the entire `100,000,000 × 10^18` base-unit supply to the deployer. The contract has no owner, role system, proxy, or externally accessible mint function, so no additional tokens can be created after deployment.

## Prerequisites

- Node.js 22 or newer
- npm
- Base Sepolia ETH for deployment

## Install and test

```bash
npm ci
npm run compile
npm test
```

To produce a Solidity coverage report:

```bash
npm run coverage
```

Coverage temporarily instruments the Solidity build. The coverage command always follows the report with `hardhat clean` and a normal compile so instrumented artifacts cannot be reused later. The deployment and verification commands also enforce their own clean, non-coverage build before proceeding.

## Configure Base Sepolia

Copy `.env.example` to `.env` and provide a dedicated deployment key:

```dotenv
BASE_SEPOLIA_RPC_URL=https://sepolia.base.org
PRIVATE_KEY=0xYOUR_PRIVATE_KEY
BASESCAN_API_KEY=YOUR_BASESCAN_API_KEY
```

Never commit `.env` or reuse a key that protects valuable assets. The public Base endpoint is suitable for light testing; a private RPC provider is preferable for repeatable production deployments.

## Pre-deployment checklist

Before every deployment:

- Use a dedicated test/deployment wallet only; never use a wallet that protects production funds or personal assets.
- Confirm Base Sepolia is selected and the connected chain ID is `84532`.
- Confirm the deployment wallet has sufficient Base Sepolia test ETH.
- Verify the printed deployer address is the intended initial token holder before deployment.
- Never commit `.env`.
- Never paste the private key into chat, GitHub, or screenshots.

Run the read-only preflight check:

```bash
npm run preflight:base-sepolia
```

The preflight validates `PRIVATE_KEY` without printing it, connects to the configured Base Sepolia RPC endpoint, refuses any chain ID other than `84532`, and prints only the chain ID, deployer address, and ETH balance. It performs no transaction.

## Controlled Base Sepolia deployment

Run these commands in order:

```bash
npm run preflight:base-sepolia
npm run deploy:base-sepolia
npm run verify:base-sepolia:recorded
```

The deployment command refuses any chain ID other than `84532` and refuses to replace an existing `deployments/base-sepolia.json` record. For an intentional replacement only, set `ALLOW_DEPLOYMENT_OVERWRITE=true` locally and rerun the complete checklist. The deployment record contains public deployment metadata only and never contains the private key or another secret.

After a successful receipt, the script makes three bounded, read-only attempts to obtain the deployment block timestamp. A temporary block lookup failure never triggers another deployment and never changes the successful receipt into a failed deployment. If the block remains unavailable, the record uses the UTC time captured locally immediately after the receipt was returned and prints a warning that identifies this safe fallback. The block timestamp remains preferred whenever it is available.

Confirm that the deployer address is the intended initial holder before deploying because the full supply is assigned irreversibly in the constructor. Tag `v0.1.0-testnet` only after the Base Sepolia deployment and recorded-address verification both succeed. Do not create the tag before those two steps are complete.

## Verify on BaseScan

After setting `BASESCAN_API_KEY`, verify the validated address in `deployments/base-sepolia.json`:

```bash
npm run verify:base-sepolia:recorded
```

**Verification must always use a clean, non-coverage build.** The recorded-address helper runs `hardhat clean`, performs a normal compile, and only then starts verification. Do not invoke verification from coverage artifacts. Optional Blockscout submission is disabled because its response must not turn a successful BaseScan verification into an overall failure; BaseScan and Sourcify remain enabled.

The constructor takes no arguments.

## Project layout

```text
contracts/VoiceSafeToken.sol  Fixed-supply ERC-20 implementation
scripts/deploy.ts             Base Sepolia-compatible deployment script
scripts/deployment-record.ts  Validated deployment record persistence
scripts/deployment-timestamp.ts Bounded timestamp lookup and mined-receipt fallback
scripts/hardhat-workflows.ts  Clean build, coverage restoration, and verification sequencing
scripts/coverage.ts           Coverage runner that restores production artifacts
scripts/preflight.ts          Read-only Base Sepolia deployment validation
scripts/preflight-utils.ts    Testable key and chain validation helpers
scripts/verify-recorded.ts    BaseScan verification from the deployment record
scripts/verification-utils.ts Verification prerequisite validation
test/DeploymentRecord.ts      Record validation and overwrite safety tests
test/DeploymentTimestamp.ts   Post-receipt block lookup resilience tests
test/HardhatWorkflows.ts      Clean build and coverage restoration workflow tests
test/VoiceSafeToken.ts        Metadata, supply, transfer, and mint-surface tests
test/Preflight.ts             Preflight key and chain safety tests
hardhat.config.ts             Compiler and network configuration
.github/workflows/ci.yml      Reproducible compile-and-test CI
```

## Security notes

- OpenZeppelin Contracts supplies the ERC-20 implementation.
- The compiler optimizer is enabled with 200 runs.
- The supply is fixed at construction and there is no privileged administrative account.
- This repository is not a substitute for an independent smart-contract audit.

## License

MIT

## Base mainnet preparation (not a release)

Mainnet planning and recovery are read-only; a separate, deliberately disabled local signing tool exists. There is no broadcast command. Never run any signing workflow in CI or on a shared machine.

### Read-only preparation

Configure BASE_MAINNET_RPC_URL, BASE_MAINNET_EXPECTED_DEPLOYER and a positive BASE_MAINNET_MAX_FEE_WEI locally. The cap is an integer in wei, not ETH. Neither preflight nor planning needs a private key. Local signer identity is checked only in the separately approved sign-only workflow. The read-only and sign-only commands reject a deployer with code, an outstanding nonce, or a predicted deployment address with nonzero nonce or nonempty code, checking both latest and pending state. Pending RPC state is advisory and does not reserve the address.

```bash
npm ci
npm run build:clean
npm run preflight:base-mainnet
npm run plan:base-mainnet
npm run check:base-mainnet-plan
```

The plan expires after 30 minutes. The read-only plan check reconstructs the unsigned transaction, compares its hash to the stored plan, re-estimates all three fee components against the configured cap and balance, and repeats the account and expiration checks after network requests. This confirms internal consistency only, not owner approval. If any check fails, stop and review the plan; do not overwrite a signing journal. The estimate includes an L2 gas limit with 20% margin, L1 data and operator fee oracle estimates, and a further 20% budget margin. Network fees can change; this is not a guarantee of total costs at inclusion. RPC failures must stop the workflow. The initial holder receives the entire supply and must be approved independently.

### Local signing and recovery

The planning, read-only plan check, signing, recovery and recorded mainnet verification commands now require the exact pinned creation and runtime bytecode fingerprints used by CI. This checks local artifact identity, not the historical testnet deployment or independent security approval. Any changed artifact stops the command; do not edit the pins to force a release. The sign-only npm entry point no longer invokes a compiler. Perform the clean build and review in a separate keyless environment first; Hardhat refuses a nonempty BASE_MAINNET_PRIVATE_KEY, including one loaded from a local .env. Keep production credentials out of build and verification environments. This reduces accidental exposure to build plugins, but does not make the signing process independent of its own runtime dependencies or remove the requirement for independent review.

Do not sign until independent security review and explicit holder, fee and transaction approvals have been obtained. On a private POSIX machine, the sign-only workflow requires BASE_MAINNET_SIGN_ONLY=true, BASE_MAINNET_APPROVED_INITIAL_HOLDER, BASE_MAINNET_APPROVED_UNSIGNED_HASH and a locally protected key matching the expected deployer. Never share keys or signatures. The command `npm run sign:base-mainnet:local` reserves an exclusive directory and persists a private signed record. A signed raw transaction can be broadcast by anyone who obtains it; protect it like a secret. The signing command itself never broadcasts. After reserving the private directory, it obtains a second complete live quote (execution gas, EIP-1559 fee data, L1 data and operator fees), reconstructs the same independently approved transaction, repeats account and balance checks, and validates plan age again. Any failed refresh retains the reservation. It never silently increases the approved gas limit or fee fields. If the plan expires during reservation, the reservation is retained and signing stops. These checks do not reserve a nonce on-chain or eliminate subsequent changes in network state. The private journal rejects symlinked state and journal paths, hard-linked files, unexpected owners, permissive modes, oversized records and concurrent changes during reads. Use a trusted local checkout with owner-controlled, non-shared ancestor directories; these checks do not protect against a malicious process running as the same user. Do not copy the journal into cloud-synced folders or backups without appropriate encryption and access controls. A partially written journal is deliberately not overwritten.

If signing is interrupted, preserve the directory and record. Never delete or overwrite state to retry an uncertain transaction. `npm run recover:base-mainnet` inspects the recorded hash, nonce, code at the receipt block and canonical receipt identity without signing or sending. A reorged or mismatched receipt is inconsistent even if its block height is below finality. A successful receipt with an unconsumed deployer nonce or inconsistent nonce readings is rejected. Recovery additionally compares the observed creation transaction against the local signed record (sender, chain, type, nonce, value, creation data and receipt block), requires inclusion in the canonical block, and rechecks the finalized block identity after historical reads. A receipt without its corresponding transaction or a mined transaction without a receipt stops inspection. A failed receipt must also have consumed the deployer nonce. A missing receipt is not evidence that no broadcast occurred. A separate authorized release procedure is still required; none is provided by this project at present.

### Offline rehearsal and remaining evidence

CI exercises the clean-build creation bytecode through mocked three-component fee estimation, approved transaction reconstruction, test-only local signing, exclusive journal persistence and recovery classification. This offline rehearsal is not actual finality, testnet broadcast or explorer verification. A separate **Base fee smoke** Actions workflow queries the fixed public Base mainnet RPC using no wallet, key or signature; its synthetic unsigned creation payload uses a fixed sample gas limit and exercises both fee oracle methods. Run locally after a clean build with `npx --no-install tsx scripts/smoke-mainnet-fees.ts`. A successful smoke check is evidence of RPC/ABI compatibility only, not a deployment estimate or an approved budget. Public RPC downtime may fail this independent check. Never fund the deterministic test key. Before release, run the keyless preflight with the independently approved public holder and budget, check all live oracle responses, and independently review the custody, local machine and authorized broadcast procedure. No real signature or production transaction is necessary for CI.

The independent **Sepolia recorded smoke** workflow reads the existing testnet deployment without any wallet or credentials. After a clean build, run `npx --no-install tsx scripts/smoke-sepolia-recorded.ts` to validate the recorded creation transaction, canonical receipt, finalized runtime bytecode and token metadata. It fails on RPC unavailability, mismatched build or changed record; it never redeploys. The default-build check remains strict. If that check fails, CI also attempts the production build profile for diagnosis; this does not clear the original failure. A historical bytecode mismatch must be resolved using the actual deployment build provenance, never by ignoring metadata or changing the recorded address. The 2026-12-08 diagnostic at ccc34f9 found equal creation byte lengths (2685 bytes) with a 2642-byte common prefix and a plausible metadata-trailer difference. The public RPC also rejected the historical receipt block as pruned. Snapshot diagnostics are now collected independently so available runtime and token metadata can be reported even if the historical canonical block is unavailable. Standard Solidity IPFS metadata multihashes and compiler version bytes, when present, are diagnostic leads for recovering the original metadata; they are not source-verification evidence. All exact bytecode, canonical receipt, finalized snapshot and metadata requirements still fail closed. An archive-capable source and original build metadata may be necessary to resolve the historical record. This is historical testnet compatibility evidence, not a new deployment rehearsal or an explorer source-verification result.

### Explorer verification (after a separately authorized deployment)

With a valid BASESCAN_API_KEY and the original private signing record, run:

```bash
npm run verify:base-mainnet:recorded
```

The command rebuilds clean artifacts, checks chain 8453, expected deployer, creation bytecode, recorded transaction receipt and canonical block, finalized runtime bytecode and token metadata/supply before invoking the explorer verifier. It requires a creation receipt (no recipient), exact canonical receipt block height/hash and inclusion of the recorded creation transaction both before and after historical reads, and an unchanged finalized block height/hash at or above the receipt height. Missing or contradictory block evidence stops explorer verification. The explorer command explicitly selects the same `default` build profile used by mainnet planning and local clean compilation; Hardhat verification otherwise defaults to `production`. Explorer submission is not a blockchain transaction. No arbitrary address is accepted. Actual mainnet verification cannot be claimed until a separately authorized deployment has finalized and the explorer has confirmed the source.

### Release gates

See [release preparation draft](docs/mainnet-release-draft.md) for proposed tokenomics, white-paper inputs and trading integration. It is an engineering planning document, not a public offer. Independent security review, legal classification and release assessment, explicit approval of the deployment and holder, and separate approval of any liquidity or sale are mandatory. The independent Dependency audit workflow reports high/critical advisories from the locked toolchain, including development dependencies used in local signing. Do not sign until these findings have been remediated or independently assessed; do not blindly use forced dependency upgrades that may change the build. Never commit signed transactions or keys. The mainnet Hardhat network has no configured signing accounts.

### Dependency remediation evidence

The **Dependency remediation candidate** workflow evaluates a non-forced `npm audit fix --package-lock-only --ignore-scripts` in a disposable, read-only CI checkout without keys. It preserves the direct dependency manifest, compares exact creation and runtime bytecode fingerprints before and after the candidate, and runs type checking and tests. The resulting lockfile, diff, source commit and audit reports are review-only artifacts. The job fails if high/critical findings remain; partial artifacts from failed runs are not evidence of compatibility. Review the complete lockfile changes and any unresolved advisories independently before applying them in a separate reviewed commit; do not copy a candidate from another source revision or automatically apply forced upgrades. The original dependency audit remains independent and mandatory. This workflow does not resolve historical Sepolia build provenance or authorize local signing.

### Unsigned mainnet plan file integrity

Mainnet preflight now requires both pinned default-build bytecode fingerprints, just like planning and signing. Plan creation, checking and local signing use an owned private POSIX plan file in a non-group/world-writable owned deployments directory. Creation is exclusive, mode 0600, and syncs the file and parent directory; reads reject symlinks, hardlinks, oversized, empty or changed files. A partial plan is not automatically replaced. Review a failed plan manually before any new plan is created. Windows plan-file operations are intentionally unsupported, as with the private signing journal. A trusted private checkout is still required: these checks are not a defense against a compromised local user or dependency, nor do they replace separate approval of the exact unsigned transaction hash. No mainnet signing or broadcast is authorized.

### Recorded fee breakdown integrity

The read-only plan check and sign-only preparation require canonical integer strings for all original fee components. The recorded gas estimate must reproduce the padded gas limit; the execution component and buffered total must match the recorded breakdown and fit the independently configured cap. These checks detect inconsistent display fields, not fabricated historical oracle evidence. Live fees and balance are checked separately, and L1/operator fees can change; the cap is not an on-chain bound. Older incomplete plans must be reviewed and regenerated, never edited or automatically replaced. No production signature or broadcast is authorized by a successful check.


### Fresh RPC reads

Mainnet preparation, local signing checks, recovery, recorded verification and the live smoke diagnostics disable ethers' short-lived request cache. Explicit rechecks therefore make separate local RPC requests. This can increase RPC traffic; remote caching, rate limits and changing chain state still apply. No new transaction authorization is implied.
