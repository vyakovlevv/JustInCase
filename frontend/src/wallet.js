import { ethers } from "ethers";
import { CONFIG } from "./config.js";

let _provider = null;
let _signer   = null;

export async function connectWallet() {
  if (!window.ethereum) throw new Error("MetaMask или другой EIP-1193 кошелёк не найден");

  await window.ethereum.request({ method: "eth_requestAccounts" });

  _provider = new ethers.BrowserProvider(window.ethereum);
  _signer   = await _provider.getSigner();

  const network = await _provider.getNetwork();
  if (Number(network.chainId) !== CONFIG.chainId) {
    await switchChain(CONFIG.chainId);
  }

  return _signer;
}

export async function switchChain(chainId) {
  await window.ethereum.request({
    method: "wallet_switchEthereumChain",
    params: [{ chainId: "0x" + chainId.toString(16) }],
  });
  _provider = new ethers.BrowserProvider(window.ethereum);
  _signer   = await _provider.getSigner();
}

export function getSigner()   { return _signer; }
export function getProvider() { return _provider; }

export function shortenAddress(addr) {
  return addr.slice(0, 6) + "…" + addr.slice(-4);
}
