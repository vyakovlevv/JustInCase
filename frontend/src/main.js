import { connectWallet, shortenAddress } from "./wallet.js";
import {
  setupWill, ping, getWill, isExpired, getTokenInfo,
  approveToken, getAllowance, claim, hasClaimed, cancelWill,
  addHeir, removeHeir, addToken, removeToken,
  setInterval as setWillInterval, ETH_SENTINEL,
} from "./contract.js";
import { fetchConfig } from "./api.js";
import {
  setWalletAddress, setStatus, setDeadline,
  showElement, hideElement, addHeirRow, collectHeirRows,
  renderHeirs, renderManageHeirs, renderManageTokens, notify,
  renderPresetTokens, showTokenPreview, hideTokenPreview,
  renderMyTokens, updateTokenBalance,
  setActiveRole, renderHeirWillInfo, renderHeirTokens,
} from "./ui.js";
import { parseContractError } from "./errors.js";
import { CONFIG } from "./config.js";
import {
  PRESET_TOKENS,
  loadSavedAddresses, saveAddress, removeAddress,
  isPreset, getPresetMeta,
} from "./tokens.js";
import { ethers } from "ethers";

let currentAddress   = null;
let currentRole      = "owner";
let currentWill      = null;   // last fetched will for owner-side validations

const heirCustomTokens = new Set();

let heirOwnerAddress = null;
let heirIsExpired    = false;
let heirIsHeir       = false;
let heirWillTokens   = [];

const tokenCache = new Map();

async function init() {
  try {
    const cfg = await fetchConfig();
    Object.assign(CONFIG, cfg);
  } catch {
  }

  document.getElementById("btnConnect").addEventListener("click", onConnect);
  document.getElementById("btnPing").addEventListener("click", onPing);
  document.getElementById("btnSetup").addEventListener("click", onSetup);
  document.getElementById("btnAddHeir").addEventListener("click", () => addHeirRow());
  document.getElementById("btnLookupToken").addEventListener("click", onLookupToken);
  document.getElementById("btnAddCustomToken").addEventListener("click", onAddCustomToken);

  document.getElementById("btnRoleOwner").addEventListener("click", () => onRoleChange("owner"));
  document.getElementById("btnRoleHeir").addEventListener("click",  () => onRoleChange("heir"));
  document.getElementById("btnSearchWill").addEventListener("click", onSearchWill);
  document.getElementById("btnHeirAddToken").addEventListener("click", onAddHeirToken);
  document.getElementById("btnCancelWill").addEventListener("click", onCancelWill);
  document.getElementById("btnSetInterval").addEventListener("click", onSetInterval);
  document.getElementById("btnAddHeirManage").addEventListener("click", onAddHeirManage);
  document.getElementById("btnAddWillToken").addEventListener("click", onAddWillToken);

  renderPresetTokens(PRESET_TOKENS, new Set(), onAddPresetToken);

  if (window.ethereum?.selectedAddress) {
    await onConnect();
  }
}

function onRoleChange(role) {
  currentRole = role;
  setActiveRole(role);

  const ownerSections = ["sectionStatus", "sectionSetup", "sectionAssets"];
  const heirSections  = ["sectionHeirSearch", "sectionHeirWill"];

  if (role === "owner") {
    ownerSections.forEach(showElement);
    heirSections.forEach(hideElement);
  } else {
    ownerSections.forEach(hideElement);
    heirSections.forEach(id => id === "sectionHeirSearch" ? showElement(id) : hideElement(id));
  }
}

async function onConnect() {
  try {
    const signer = await connectWallet();
    currentAddress = await signer.getAddress();
    setWalletAddress(shortenAddress(currentAddress));
    showElement("roleSelector");
    await Promise.all([refreshWillStatus(), refreshMyTokens()]);
  } catch (e) {
    notify(parseContractError(e), true);
  }
}

async function onPing() {
  if (!currentAddress) return;
  try {
    setStatus("Отправка транзакции…", "warn");
    const tx = await ping();
    await tx.wait();
    notify("Ping отправлен! Таймер сброшен.");
    await refreshWillStatus();
  } catch (e) {
    notify(parseContractError(e), true);
    setStatus("Ошибка при отправке ping", "dead");
  }
}

async function autoApproveTokens(tokenAddresses) {
  const addresses = tokenAddresses.filter(
    a => a.toLowerCase() !== ETH_SENTINEL.toLowerCase()
  );
  if (!addresses.length) return;

  setStatus("Проверка токенов…", "warn");

  const checks = await Promise.allSettled(
    addresses.map(async addr => {
      const info = await getTokenInfo(addr, currentAddress);
      tokenCache.set(addr.toLowerCase(), info);
      if (!info.rawBalance || info.rawBalance === 0n) return null;
      const allowance = await getAllowance(addr, currentAddress);
      if (allowance >= info.rawBalance) return null;
      return { addr, symbol: info.symbol };
    })
  );

  const toApprove = checks
    .filter(r => r.status === "fulfilled" && r.value !== null)
    .map(r => r.value);

  for (const { addr, symbol } of toApprove) {
    setStatus(`Approve для ${symbol}…`, "warn");
    const tx = await approveToken(addr, ethers.MaxUint256);
    await tx.wait();
  }
}

// ── Frontend validation helpers ───────────────────────────────────────────────

function validateHeirs(heirs) {
  if (!heirs.length) return "Добавьте хотя бы одного наследника";

  const seen = new Set();
  for (const h of heirs) {
    if (!ethers.isAddress(h.address))
      return `Некорректный адрес наследника: ${h.address}`;
    if (currentAddress && h.address.toLowerCase() === currentAddress.toLowerCase())
      return "Завещатель не может быть собственным наследником";
    if (h.share <= 0 || h.share > 100)
      return `Доля должна быть от 1% до 100% (указано: ${h.share}%)`;
    if (seen.has(h.address.toLowerCase()))
      return `Дублирующийся адрес наследника: ${h.address}`;
    seen.add(h.address.toLowerCase());
  }

  const total = heirs.reduce((s, h) => s + h.share, 0);
  if (total > 100)
    return `Сумма долей ${total}% превышает 100%`;

  return null;
}

// ── Owner actions ─────────────────────────────────────────────────────────────

async function onSetup() {
  if (!currentAddress) return;
  try {
    const intervalDays = Number(document.getElementById("inputInterval").value);
    const heirs        = collectHeirRows();

    if (!intervalDays || intervalDays < 1) {
      notify("Интервал должен быть не менее 1 дня", true);
      return;
    }

    const heirError = validateHeirs(heirs);
    if (heirError) { notify(heirError, true); return; }

    const allAddresses = loadSavedAddresses();

    setStatus("Отправка транзакции…", "warn");
    await autoApproveTokens(allAddresses);

    // Include only tokens the owner actually holds
    const tokenAddresses = allAddresses.filter(addr => {
      const cached = tokenCache.get(addr.toLowerCase());
      return cached?.rawBalance && cached.rawBalance > 0n;
    });

    const tx = await setupWill(intervalDays, heirs, tokenAddresses);
    await tx.wait();
    notify("Завещание сохранено!");

    await refreshWillStatus();
  } catch (e) {
    notify(parseContractError(e), true);
    setStatus("Ошибка", "dead");
  }
}

async function onAddPresetToken(preset) {
  saveAddress(preset.address);
  tokenCache.set(preset.address.toLowerCase(), {
    address:  preset.address,
    symbol:   preset.symbol,
    name:     preset.name,
    decimals: preset.decimals,
    balance:  null,
  });
  refreshPresetChips();
  await refreshMyTokens();
}

async function onLookupToken() {
  const address = document.getElementById("inputCustomToken").value.trim();
  if (!address) return;

  if (!ethers.isAddress(address)) {
    notify("Введите корректный Ethereum адрес токена", true);
    return;
  }

  hideTokenPreview();
  document.getElementById("btnLookupToken").textContent = "Загрузка…";
  document.getElementById("btnLookupToken").disabled = true;

  try {
    const info = await getTokenInfo(address, currentAddress);
    tokenCache.set(address.toLowerCase(), info);
    showTokenPreview(info);
    showElement("btnAddCustomToken");
  } catch (e) {
    notify(parseContractError(e), true);
  } finally {
    document.getElementById("btnLookupToken").textContent = "Проверить";
    document.getElementById("btnLookupToken").disabled = false;
  }
}

function onAddCustomToken() {
  const address = document.getElementById("inputCustomToken").value.trim();
  if (!address) return;

  saveAddress(address);
  hideTokenPreview();
  document.getElementById("inputCustomToken").value = "";
  refreshPresetChips();
  refreshMyTokens();
  notify("Токен добавлен!");
}

async function onRemoveToken(address) {
  removeAddress(address);
  tokenCache.delete(address.toLowerCase());
  refreshPresetChips();
  await refreshMyTokens();
  notify("Токен удалён");
}

function refreshPresetChips() {
  const added = new Set(loadSavedAddresses().map(a => a.toLowerCase()));
  renderPresetTokens(PRESET_TOKENS, added, onAddPresetToken);
}

async function refreshMyTokens() {
  const addresses = loadSavedAddresses();

  const tokens = addresses.map(addr => {
    const cached = tokenCache.get(addr.toLowerCase());
    return cached ?? {
      address: addr,
      symbol:  isPreset(addr) ? getPresetMeta(addr).symbol : addr.slice(0, 6) + "…",
      name:    isPreset(addr) ? getPresetMeta(addr).name   : "Неизвестный токен",
      balance: null,
    };
  });

  renderMyTokens(tokens, onRemoveToken);

  if (!currentAddress || !addresses.length) return;

  await Promise.allSettled(
    addresses.map(async addr => {
      try {
        const info = await getTokenInfo(addr, currentAddress);
        tokenCache.set(addr.toLowerCase(), info);
        updateTokenBalance(addr, info.balance, info.symbol);
      } catch {
        updateTokenBalance(addr, "Ошибка", "");
      }
    })
  );
}

async function refreshWillStatus() {
  try {
    const will    = await getWill(currentAddress);
    const expired = await isExpired(currentAddress);

    if (will.interval === 0) {
      currentWill = null;
      setStatus("Завещание не настроено", "idle");
      showWillForm(false);
      return;
    }

    currentWill = will;

    if (expired) {
      setStatus("⚠️ Таймер истёк — наследники могут востребовать активы", "dead");
    } else {
      const daysLeft = Math.ceil((will.deadline - Date.now() / 1000) / 86400);
      setStatus(`✅ Активно — осталось ${daysLeft} дн.`, "ok");
    }

    setDeadline(will.deadline);
    showElement("timerBlock");
    renderHeirs(will.heirs);

    const intervalDays = Math.round(will.interval / 86400);
    document.getElementById("inputInterval").value     = intervalDays;
    document.getElementById("inputIntervalEdit").value = intervalDays;
    renderManageHeirs(will.heirs, onRemoveHeirManage);
    renderManageTokens(will.tokens, onRemoveWillToken);

    showWillForm(true);
  } catch {
    currentWill = null;
    setStatus("Завещание не создано", "idle");
    showWillForm(false);
  }
}

function showWillForm(willExists) {
  if (willExists) {
    hideElement("willCreateForm");
    showElement("willCancelBlock");
  } else {
    showElement("willCreateForm");
    hideElement("willCancelBlock");
  }
}

async function onSetInterval() {
  const days = Number(document.getElementById("inputIntervalEdit").value);
  if (!days || days < 1) {
    notify("Интервал должен быть не менее 1 дня", true);
    return;
  }
  try {
    setStatus("Отправка транзакции…", "warn");
    const tx = await setWillInterval(days);
    await tx.wait();
    notify("Интервал обновлён");
    await refreshWillStatus();
  } catch (e) {
    notify(parseContractError(e), true);
    setStatus("Ошибка", "dead");
  }
}

async function onAddHeirManage() {
  const address = document.getElementById("inputNewHeirAddr").value.trim();
  const share   = Number(document.getElementById("inputNewHeirShare").value);

  if (!ethers.isAddress(address)) {
    notify("Введите корректный Ethereum адрес наследника", true);
    return;
  }
  if (currentAddress && address.toLowerCase() === currentAddress.toLowerCase()) {
    notify("Завещатель не может быть собственным наследником", true);
    return;
  }
  if (!share || share <= 0 || share > 100) {
    notify("Доля должна быть от 1% до 100%", true);
    return;
  }

  // Check if adding/updating this heir would push the total over 100%
  if (currentWill) {
    const otherShares = currentWill.heirs
      .filter(h => h.address.toLowerCase() !== address.toLowerCase())
      .reduce((s, h) => s + h.share, 0);
    if (otherShares + share > 100) {
      notify(
        `Сумма долей превысит 100%: уже распределено ${otherShares.toFixed(2)}%, добавляется ${share}%`,
        true
      );
      return;
    }
  }

  try {
    setStatus("Отправка транзакции…", "warn");
    const tx = await addHeir(address, share);
    await tx.wait();
    notify("Наследник добавлен");
    document.getElementById("inputNewHeirAddr").value  = "";
    document.getElementById("inputNewHeirShare").value = "";
    await refreshWillStatus();
  } catch (e) {
    notify(parseContractError(e), true);
    setStatus("Ошибка", "dead");
  }
}

async function onRemoveHeirManage(address) {
  try {
    setStatus("Отправка транзакции…", "warn");
    const tx = await removeHeir(address);
    await tx.wait();
    notify("Наследник удалён");
    await refreshWillStatus();
  } catch (e) {
    notify(parseContractError(e), true);
    setStatus("Ошибка", "dead");
  }
}

async function onAddWillToken() {
  const address = document.getElementById("inputNewTokenAddr").value.trim();
  if (!ethers.isAddress(address)) {
    notify("Введите корректный адрес токена", true);
    return;
  }
  if (currentWill?.tokens.some(t => t.toLowerCase() === address.toLowerCase())) {
    notify("Этот токен уже добавлен в завещание", true);
    return;
  }
  try {
    const info = await getTokenInfo(address, currentAddress);
    if (info.rawBalance && info.rawBalance > 0n) {
      const allowance = await getAllowance(address, currentAddress);
      if (allowance < info.rawBalance) {
        setStatus(`Approve для ${info.symbol}…`, "warn");
        const approveTx = await approveToken(address, ethers.MaxUint256);
        await approveTx.wait();
      }
    }
    setStatus("Отправка транзакции…", "warn");
    const tx = await addToken(address);
    await tx.wait();
    notify("Токен добавлен в завещание");
    document.getElementById("inputNewTokenAddr").value = "";
    await refreshWillStatus();
  } catch (e) {
    notify(parseContractError(e), true);
    setStatus("Ошибка", "dead");
  }
}

async function onRemoveWillToken(address) {
  try {
    setStatus("Отправка транзакции…", "warn");
    const tx = await removeToken(address);
    await tx.wait();
    notify("Токен удалён из завещания");
    await refreshWillStatus();
  } catch (e) {
    notify(parseContractError(e), true);
    setStatus("Ошибка", "dead");
  }
}

async function onCancelWill() {
  const btn = document.getElementById("btnCancelWill");
  btn.disabled = true;
  btn.textContent = "Отмена…";
  try {
    setStatus("Отправка транзакции…", "warn");
    const tx = await cancelWill();
    await tx.wait();
    notify("Завещание отменено");
    document.getElementById("heirsList").innerHTML = "";
    document.getElementById("inputInterval").value = "30";
    hideElement("timerBlock");
    await refreshWillStatus();
  } catch (e) {
    notify(parseContractError(e), true);
    setStatus("Ошибка при отмене завещания", "dead");
  } finally {
    btn.disabled = false;
    btn.textContent = "Отменить завещание";
  }
}

// ── Heir actions ──────────────────────────────────────────────────────────────

async function onSearchWill() {
  const raw = document.getElementById("inputOwnerAddress").value.trim();
  if (!ethers.isAddress(raw)) {
    notify("Введите корректный Ethereum адрес", true);
    return;
  }

  heirOwnerAddress = raw;
  heirCustomTokens.clear();

  const btn = document.getElementById("btnSearchWill");
  btn.disabled    = true;
  btn.textContent = "Поиск…";

  try {
    const [will, expired] = await Promise.all([
      getWill(heirOwnerAddress),
      isExpired(heirOwnerAddress),
    ]);

    heirIsExpired  = expired;
    heirIsHeir     = will.heirs.some(h => h.address.toLowerCase() === currentAddress.toLowerCase());
    heirWillTokens = will.tokens;

    renderHeirWillInfo(will, heirIsExpired, heirIsHeir);
    showElement("sectionHeirWill");

    await refreshHeirTokens();
  } catch (e) {
    notify("Ошибка при поиске завещания: " + parseContractError(e), true);
  } finally {
    btn.disabled    = false;
    btn.textContent = "Найти завещание";
  }
}

async function onAddHeirToken() {
  const address = document.getElementById("inputHeirCustomToken").value.trim();
  if (!ethers.isAddress(address)) {
    notify("Введите корректный адрес токена", true);
    return;
  }
  heirCustomTokens.add(address);
  document.getElementById("inputHeirCustomToken").value = "";
  await refreshHeirTokens();
}

async function onClaimToken(tokenAddress) {
  if (!heirOwnerAddress) return;
  try {
    notify("Отправка транзакции…");
    const tx = await claim(heirOwnerAddress, tokenAddress);
    await tx.wait();
    notify("Активы получены!");
    await refreshHeirTokens();
  } catch (e) {
    notify(parseContractError(e), true);
  }
}

async function refreshHeirTokens() {
  if (!heirOwnerAddress) return;

  // Will tokens are the source of truth; heir can supplement with custom additions
  const seen = new Set();
  const allTokens = [];

  for (const addr of [...heirWillTokens, ...heirCustomTokens]) {
    const key = addr.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      const preset = getPresetMeta(addr);
      allTokens.push({
        address:      addr,
        symbol:       preset?.symbol ?? addr.slice(0, 6) + "…",
        name:         preset?.name   ?? "Токен",
        ownerBalance: null,
      });
    }
  }

  renderHeirTokens(allTokens.map(t => ({ ...t, status: "loading" })), onClaimToken);

  const enriched = await Promise.all(allTokens.map(async t => {
    const [balanceResult, claimResult] = await Promise.allSettled([
      getTokenInfo(t.address, heirOwnerAddress),
      (heirIsHeir && heirIsExpired)
        ? hasClaimed(heirOwnerAddress, t.address, currentAddress)
        : Promise.resolve(null),
    ]);

    if (balanceResult.status === "fulfilled") {
      const info = balanceResult.value;
      t = { ...t, symbol: info.symbol, name: info.name, ownerBalance: info.balance };
    }

    let status;
    if (!heirIsHeir) {
      status = "not_heir";
    } else if (!heirIsExpired) {
      status = "not_expired";
    } else if (claimResult.status === "fulfilled" && claimResult.value !== null) {
      status = claimResult.value ? "claimed" : "claimable";
    } else {
      status = "error";
    }

    return { ...t, status };
  }));

  renderHeirTokens(enriched, onClaimToken);
}

init();
