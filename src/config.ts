import { injected, createConfig, http } from "wagmi";
import { anvil, sepolia } from "wagmi/chains";
import { getAddress, isAddress } from "viem";

const configuredChainId = Number(import.meta.env.VITE_CHAIN_ID ?? "11155111");
const configuredAddress = import.meta.env.VITE_CONTRACT_ADDRESS ?? "";

export const targetChainId =
  configuredChainId === anvil.id ? anvil.id : sepolia.id;

export const contractAddress =
  isAddress(configuredAddress) && configuredAddress !== "0x0000000000000000000000000000000000000000"
    ? getAddress(configuredAddress)
    : undefined;

export const config = createConfig({
  chains: [sepolia, anvil],
  connectors: [injected({ shimDisconnect: true })],
  transports: {
    [sepolia.id]: http(import.meta.env.VITE_SEPOLIA_RPC_URL || undefined),
    [anvil.id]: http(import.meta.env.VITE_ANVIL_RPC_URL || "http://127.0.0.1:8545"),
  },
});
