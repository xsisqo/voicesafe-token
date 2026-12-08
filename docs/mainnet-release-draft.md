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
