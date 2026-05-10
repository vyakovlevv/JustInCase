export const CONFIG = {
  contractAddress: import.meta.env.VITE_CONTRACT_ADDRESS ?? "0x0000000000000000000000000000000000000000",
  chainId: Number(import.meta.env.VITE_CHAIN_ID ?? "11155111"), // Sepolia
  rpcUrl: import.meta.env.VITE_RPC_URL ?? "",
};
