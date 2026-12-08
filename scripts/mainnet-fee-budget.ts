export function validateMainnetFeeBudget(input: { execution: bigint; l1Data: bigint; operator: bigint; balance: bigint; approvedMaximum: bigint }): bigint {
  const { execution, l1Data, operator, balance, approvedMaximum } = input;
  if (execution <= 0n || l1Data < 0n || operator < 0n || balance < 0n || approvedMaximum <= 0n) throw new Error("Invalid fee budget inputs.");
  const total = execution + l1Data + operator;
  const buffered = (total * 120n + 99n) / 100n;
  if (buffered > approvedMaximum) throw new Error("Estimated fees exceed approved maximum.");
  if (buffered > balance) throw new Error("Insufficient deployment balance.");
  return buffered;
}
