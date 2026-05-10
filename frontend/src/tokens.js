export const PRESET_TOKENS = [
  {
    symbol:   "USDC",
    name:     "USD Coin",
    address:  "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
    decimals: 6,
    color:    "#2775CA",
  },
  {
    symbol:   "WETH",
    name:     "Wrapped Ether",
    address:  "0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14",
    decimals: 18,
    color:    "#627EEA",
  },
  {
    symbol:   "LINK",
    name:     "Chainlink",
    address:  "0x779877A7B0D9E8603169DdbD7836e478b4624789",
    decimals: 18,
    color:    "#2A5ADA",
  },
  {
    symbol:   "DAI",
    name:     "Dai Stablecoin",
    address:  "0xFF34B3d4Aee8ddCd6F9AFFFB6Fe49bD371b8a357",
    decimals: 18,
    color:    "#F5AC37",
  },
  {
    symbol:   "UNI",
    name:     "Uniswap",
    address:  "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984",
    decimals: 18,
    color:    "#FF007A",
  },
];

const STORAGE_KEY = "jic_tokens";

export function loadSavedAddresses() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function saveAddress(address) {
  const list = loadSavedAddresses();
  const norm = address.toLowerCase();
  if (!list.map(a => a.toLowerCase()).includes(norm)) {
    list.push(address);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }
}

export function removeAddress(address) {
  const list = loadSavedAddresses().filter(
    a => a.toLowerCase() !== address.toLowerCase()
  );
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

export function isPreset(address) {
  return PRESET_TOKENS.some(t => t.address.toLowerCase() === address.toLowerCase());
}

export function getPresetMeta(address) {
  return PRESET_TOKENS.find(t => t.address.toLowerCase() === address.toLowerCase());
}
