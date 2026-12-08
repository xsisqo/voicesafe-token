import { JsonRpcProvider, type FetchRequest } from "ethers";

// Ethers AbstractProvider otherwise shares identical requests for a short
// interval. Explicit rechecks must not reuse a previous local cached result.
// This does not control caching at the RPC server or make reads atomic.
export function createFreshRpcProvider(url: string | FetchRequest, options: {batchMaxCount?: number} = {}): JsonRpcProvider {
  return new JsonRpcProvider(url, undefined, {...options, cacheTimeout: -1});
}
