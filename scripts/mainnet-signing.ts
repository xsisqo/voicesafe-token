import { Transaction, getAddress, getBytes, keccak256, type Wallet } from "ethers";
import { validateMainnetPlan } from "./mainnet-plan-validation.js";
import { validateMainnetFeeBudget } from "./mainnet-fee-budget.js";
import type { FeeOracle } from "./mainnet-live-fees.js";
import { checkDeploymentAccount } from "./mainnet-account-check.js";

function wei(value: unknown): bigint {
  if (typeof value !== "string" || !/^(0|[1-9][0-9]*)$/.test(value)) throw new Error("Invalid integer field.");
  return BigInt(value);
}

export async function prepareApprovedTransaction(plan: unknown, input: {
  from: string; nonce: number; now: number; data: string; approvedHash: string;
  approvedMaximum: bigint; balance: bigint; estimatedGas: bigint;
  currentMaxFeePerGas: bigint; currentPriorityFee: bigint;
}, oracle: FeeOracle): Promise<{transaction: Transaction; buffered: bigint}> {
  validateMainnetPlan(plan, {...input, bytecodeHash: keccak256(input.data)});
  const p = plan as Record<string, unknown>;
  if (wei(p.approvedMaximumWei) !== input.approvedMaximum) throw new Error("Approved fee cap changed.");
  const gasLimit = wei(p.gasLimit);
  const maxFeePerGas = wei(p.maxFeePerGas);
  const maxPriorityFeePerGas = wei(p.maxPriorityFeePerGas);
  // Recorded display fields must agree with the original padded transaction.
  // They are historical estimates, not authenticated RPC evidence or approval.
  const recordedGas = wei(p.estimatedExecutionGas);
  const recordedExecution = wei(p.executionWei);
  const recordedL1 = wei(p.l1DataWei);
  const recordedOperator = wei(p.operatorWei);
  const recordedBudget = wei(p.estimatedBudgetWei);
  if (recordedGas <= 0n || gasLimit !== (recordedGas * 120n + 99n) / 100n ||
      recordedExecution !== gasLimit * maxFeePerGas ||
      recordedBudget !== validateMainnetFeeBudget({
        execution: recordedExecution, l1Data: recordedL1, operator: recordedOperator,
        balance: input.approvedMaximum, approvedMaximum: input.approvedMaximum
      })) throw new Error("Recorded fee breakdown is inconsistent.");
  const expectedPaddedGas = (input.estimatedGas * 120n + 99n) / 100n;
  if (input.estimatedGas <= 0n || gasLimit < expectedPaddedGas || maxFeePerGas <= 0n ||
      maxPriorityFeePerGas > maxFeePerGas || input.currentMaxFeePerGas <= 0n ||
      input.currentPriorityFee < 0n || input.currentPriorityFee > input.currentMaxFeePerGas ||
      maxFeePerGas < input.currentMaxFeePerGas ||
      maxPriorityFeePerGas < input.currentPriorityFee) throw new Error("Live gas or fee requirement exceeds plan.");
  const tx = Transaction.from({
    type: 2, chainId: 8453n, nonce: input.nonce, gasLimit, maxFeePerGas, maxPriorityFeePerGas,
    data: input.data, value: 0n, accessList: []
  });
  if (p.unsignedTransactionHash !== tx.unsignedHash || input.approvedHash !== tx.unsignedHash) throw new Error("Transaction hash is not explicitly approved.");
  const [l1Data, operator] = await Promise.all([
    oracle.l1(BigInt(getBytes(tx.unsignedSerialized).length)), oracle.operator(gasLimit)
  ]);
  if (typeof l1Data !== "bigint" || typeof operator !== "bigint") throw new Error("Invalid oracle response.");
  const buffered = validateMainnetFeeBudget({
    execution: gasLimit * maxFeePerGas, l1Data, operator, balance: input.balance, approvedMaximum: input.approvedMaximum
  });
  return {transaction: tx, buffered};
}

export async function signApprovedTransaction(wallet: Wallet, tx: Transaction, expectedHolder: string): Promise<{raw: string; hash: string}> {
  if (getAddress(wallet.address) !== getAddress(expectedHolder) || tx.chainId !== 8453n ||
      tx.type !== 2 || tx.to !== null || tx.value !== 0n || tx.signature !== null) throw new Error("Unexpected signer or transaction.");
  const raw = await wallet.signTransaction({
    type: 2, chainId: tx.chainId, nonce: tx.nonce, gasLimit: tx.gasLimit,
    maxFeePerGas: tx.maxFeePerGas, maxPriorityFeePerGas: tx.maxPriorityFeePerGas,
    data: tx.data, value: 0n, accessList: []
  });
  const signed = Transaction.from(raw);
  if (signed.from !== wallet.address || signed.unsignedHash !== tx.unsignedHash || !signed.hash) throw new Error("Signed transaction mismatch.");
  return {raw, hash: signed.hash};
}

/** Recheck account state and plan age after slow fee-oracle requests.
 * This is advisory, not a reservation of blockchain state.
 */
export async function assertPlanStillCurrent(plan: unknown, tx: Transaction, from: string,
  reader: Parameters<typeof checkDeploymentAccount>[0] & {
    getBalance(address: string, blockTag: "latest" | "pending"): Promise<bigint>;
    getNetwork(): Promise<{chainId: bigint}>;
  }, buffered: bigint, clock: () => number = Date.now): Promise<void> {
  if (typeof buffered !== "bigint" || buffered <= 0n) throw new Error("Invalid live fee budget.");
  const [account, latestBalance, pendingBalance] = await Promise.all([
    checkDeploymentAccount(reader, from), reader.getBalance(from, "latest"), reader.getBalance(from, "pending")
  ]);
  if (account.nonce !== tx.nonce) throw new Error("Deployment nonce changed during validation.");
  if (typeof latestBalance !== "bigint" || typeof pendingBalance !== "bigint" ||
      latestBalance < buffered || pendingBalance < buffered) throw new Error("Deployment balance changed or insufficient.");
  if ((await reader.getNetwork()).chainId !== 8453n) throw new Error("Deployment network changed.");
  validateMainnetPlan(plan, { from, nonce: account.nonce, bytecodeHash: keccak256(tx.data), now: clock() });
}

type LivePlanReader = Parameters<typeof assertPlanStillCurrent>[3] & {
  estimateGas(tx: {from: string; data: string; value: bigint}): Promise<bigint>;
  getFeeData(): Promise<{maxFeePerGas: bigint | null; maxPriorityFeePerGas: bigint | null}>;
};

/** Obtain a new quote, including after a signing reservation, without changing
 * the independently approved unsigned transaction. No state is reserved on-chain. */
export async function refreshApprovedPlan(plan: unknown, approval: {
  from: string; data: string; approvedHash: string; approvedMaximum: bigint;
}, reader: LivePlanReader, oracle: FeeOracle, clock: () => number = Date.now) {
  if ((await reader.getNetwork()).chainId !== 8453n) throw new Error("Wrong network.");
  const {nonce, address: predictedAddress} = await checkDeploymentAccount(reader, approval.from);
  validateMainnetPlan(plan, {from: approval.from, nonce, bytecodeHash: keccak256(approval.data), now: clock()});
  const [estimatedGas, fees, balance] = await Promise.all([
    reader.estimateGas({from:approval.from,data:approval.data,value:0n}),
    reader.getFeeData(), reader.getBalance(approval.from, "latest")
  ]);
  if (fees.maxFeePerGas === null || fees.maxPriorityFeePerGas === null) throw new Error("Missing live fees.");
  const prepared = await prepareApprovedTransaction(plan, {
    ...approval, nonce, now:clock(), balance, estimatedGas,
    currentMaxFeePerGas:fees.maxFeePerGas, currentPriorityFee:fees.maxPriorityFeePerGas
  }, oracle);
  await assertPlanStillCurrent(plan, prepared.transaction, approval.from, reader, prepared.buffered, clock);
  return {...prepared, predictedAddress};
}
