import { Contract, Transaction, getBytes, type JsonRpcProvider } from "ethers";
import { validateMainnetFeeBudget } from "./mainnet-fee-budget.js";

export const GAS_PRICE_ORACLE = "0x420000000000000000000000000000000000000F";
export type FeeOracle = {
  l1: (unsignedBytes: bigint) => Promise<bigint>;
  operator: (gasLimit: bigint) => Promise<bigint>;
};

export function liveFeeOracle(provider: JsonRpcProvider): FeeOracle {
  const oracle = new Contract(GAS_PRICE_ORACLE, [
    "function getL1FeeUpperBound(uint256 unsignedTxSize) view returns (uint256)",
    "function getOperatorFee(uint256 gasUsed) view returns (uint256)"
  ], provider);
  return {
    l1: async (size) => await oracle.getL1FeeUpperBound(size) as bigint,
    operator: async (gas) => await oracle.getOperatorFee(gas) as bigint
  };
}

export async function estimateFullMainnetFees(input: {
  data: string; nonce: number; estimatedGas: bigint; maxFeePerGas: bigint;
  maxPriorityFeePerGas: bigint; balance: bigint; approvedMaximum: bigint;
}, oracle: FeeOracle) {
  if (!Number.isSafeInteger(input.nonce) || input.nonce < 0 ||
      input.estimatedGas <= 0n || input.maxFeePerGas <= 0n ||
      input.maxPriorityFeePerGas < 0n || input.maxPriorityFeePerGas > input.maxFeePerGas ||
      getBytes(input.data).length === 0) throw new Error("Invalid deployment fee inputs.");
  const gasLimit = (input.estimatedGas * 120n + 99n) / 100n;
  const transaction = Transaction.from({
    type: 2, chainId: 8453n, nonce: input.nonce, gasLimit,
    maxFeePerGas: input.maxFeePerGas, maxPriorityFeePerGas: input.maxPriorityFeePerGas,
    data: input.data, value: 0n, accessList: []
  });
  const unsignedBytes = BigInt(getBytes(transaction.unsignedSerialized).length);
  // Fjord oracle adds signature overhead internally. Never silently substitute zero on RPC failure.
  const [l1Data, operator] = await Promise.all([oracle.l1(unsignedBytes), oracle.operator(gasLimit)]);
  if (typeof l1Data !== "bigint" || typeof operator !== "bigint") throw new Error("Invalid oracle response.");
  const execution = gasLimit * input.maxFeePerGas;
  const buffered = validateMainnetFeeBudget({ execution, l1Data, operator, balance: input.balance, approvedMaximum: input.approvedMaximum });
  return { transaction, gasLimit, unsignedBytes, execution, l1Data, operator, buffered };
}
