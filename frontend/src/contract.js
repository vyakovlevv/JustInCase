import { ethers } from "ethers";
import { JUSTINCASE_ABI, ERC20_ABI } from "./abi.js";
import { CONFIG } from "./config.js";
import { getSigner, getProvider } from "./wallet.js";

export const ETH_SENTINEL = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";

function getContract() {
  return new ethers.Contract(CONFIG.contractAddress, JUSTINCASE_ABI, getSigner());
}

export async function setupWill(intervalDays, heirs, tokenAddresses = []) {
  const intervalSec = BigInt(intervalDays) * 86400n;
  const heirParams  = heirs.map(h => ({
    addr:     h.address,
    shareBps: Math.round(h.share * 100),
  }));
  return getContract().setup(intervalSec, heirParams, tokenAddresses);
}

export async function ping() {
  return getContract().ping();
}

export async function addHeir(address, sharePercent) {
  return getContract().addHeir(address, Math.round(sharePercent * 100));
}

export async function removeHeir(address) {
  return getContract().removeHeir(address);
}

export async function addToken(tokenAddress) {
  return getContract().addToken(tokenAddress);
}

export async function removeToken(tokenAddress) {
  return getContract().removeToken(tokenAddress);
}

export async function setInterval(days) {
  return getContract().setInterval(BigInt(days) * 86400n);
}

export async function cancelWill() {
  return getContract().cancelWill();
}

export async function claim(ownerAddress, tokenAddress) {
  return getContract().claim(ownerAddress, tokenAddress);
}

export async function getWill(ownerAddress) {
  const [lastPing, interval, deadline, heirs, tokens] =
    await getContract().getWill(ownerAddress);

  return {
    lastPing: Number(lastPing),
    interval: Number(interval),
    deadline: Number(deadline),
    heirs: heirs.map(h => ({
      address:  h.addr,
      share:    Number(h.shareBps) / 100,
    })),
    tokens: [...tokens],
  };
}

export async function isExpired(ownerAddress) {
  return getContract().isExpired(ownerAddress);
}

export async function getTokenInfo(tokenAddress, ownerAddress = null) {
  if (!ethers.isAddress(tokenAddress)) throw new Error("Некорректный адрес контракта");

  const token = new ethers.Contract(tokenAddress, ERC20_ABI, getProvider());

  const calls = [token.symbol(), token.name(), token.decimals()];
  if (ownerAddress) calls.push(token.balanceOf(ownerAddress));

  let results;
  try {
    results = await Promise.all(calls);
  } catch {
    throw new Error("Адрес не является ERC-20 контрактом или недоступен");
  }

  const [symbol, name, decimals, rawBalance] = results;
  return {
    address:    tokenAddress,
    symbol,
    name,
    decimals:   Number(decimals),
    balance:    rawBalance !== undefined ? ethers.formatUnits(rawBalance, decimals) : null,
    rawBalance: rawBalance ?? null,
  };
}

export async function approveToken(tokenAddress, amount) {
  const token = new ethers.Contract(tokenAddress, ERC20_ABI, getSigner());
  return token.approve(CONFIG.contractAddress, amount);
}

export async function getAllowance(tokenAddress, ownerAddress) {
  const token = new ethers.Contract(tokenAddress, ERC20_ABI, getProvider());
  return token.allowance(ownerAddress, CONFIG.contractAddress);
}

export async function hasClaimed(ownerAddress, tokenAddress, heirAddress) {
  return getContract().hasClaimed(ownerAddress, tokenAddress, heirAddress);
}
