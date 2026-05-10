export function showElement(id)  { document.getElementById(id)?.classList.remove("hidden"); }
export function hideElement(id)  { document.getElementById(id)?.classList.add("hidden"); }

export function setWalletAddress(addr) {
  const el = document.getElementById("walletAddress");
  el.textContent = addr;
  el.classList.remove("hidden");
  document.getElementById("btnConnect").textContent = "Подключено";
}

export function setStatus(text, type = "idle") {
  const el = document.getElementById("statusContent");
  el.textContent = text;
  el.className = `status-${type}`;
}

export function setDeadline(unixTimestamp) {
  const el = document.getElementById("nextDeadline");
  el.textContent = new Date(unixTimestamp * 1000).toLocaleString("ru-RU");
}

export function renderHeirs(heirs) {
  const container = document.getElementById("heirsList");
  container.innerHTML = "";
  heirs.forEach(h => addHeirRow(h.address, h.share));
}

export function addHeirRow(address = "", share = "") {
  const tmpl      = document.getElementById("tmplHeirRow");
  const clone     = tmpl.content.cloneNode(true);
  const row       = clone.querySelector(".heir-row");
  const addrIn    = clone.querySelector(".heir-addr");
  const shareIn   = clone.querySelector(".heir-share");
  const removeBtn = clone.querySelector(".heir-remove");

  addrIn.value  = address;
  shareIn.value = share;
  removeBtn.addEventListener("click", () => row.remove());

  document.getElementById("heirsList").appendChild(clone);
}

export function collectHeirRows() {
  return [...document.querySelectorAll(".heir-row")].map(row => ({
    address: row.querySelector(".heir-addr").value.trim(),
    share:   Number(row.querySelector(".heir-share").value),
  })).filter(h => h.address && h.share > 0);
}

export function renderPresetTokens(presets, addedAddresses, onAdd) {
  const container = document.getElementById("presetTokensList");
  container.innerHTML = "";

  presets.forEach(token => {
    const added = addedAddresses.has(token.address.toLowerCase());
    const chip  = document.createElement("div");
    chip.className = "token-chip" + (added ? " token-chip--added" : "");
    chip.innerHTML = `
      <span class="token-chip__badge" style="background:${token.color}">${token.symbol[0]}</span>
      <span class="token-chip__info">
        <strong>${token.symbol}</strong>
        <small>${token.name}</small>
      </span>
      <button class="btn btn--sm ${added ? "btn--secondary" : "btn--primary"}" ${added ? "disabled" : ""}>
        ${added ? "Добавлен" : "+ Добавить"}
      </button>
    `;
    if (!added) {
      chip.querySelector("button").addEventListener("click", () => onAdd(token));
    }
    container.appendChild(chip);
  });
}

export function showTokenPreview(info) {
  const el = document.getElementById("tokenPreview");
  el.innerHTML = `
    <div class="token-preview__row">
      <span class="token-preview__label">Символ</span>
      <strong>${escHtml(info.symbol)}</strong>
    </div>
    <div class="token-preview__row">
      <span class="token-preview__label">Название</span>
      <span>${escHtml(info.name)}</span>
    </div>
    <div class="token-preview__row">
      <span class="token-preview__label">Decimals</span>
      <span>${info.decimals}</span>
    </div>
    ${info.balance !== null ? `
    <div class="token-preview__row">
      <span class="token-preview__label">Баланс</span>
      <strong>${formatBalance(info.balance)} ${escHtml(info.symbol)}</strong>
    </div>` : ""}
  `;
  el.classList.remove("hidden");
}

export function hideTokenPreview() {
  document.getElementById("tokenPreview").classList.add("hidden");
  document.getElementById("btnAddCustomToken").classList.add("hidden");
}

export function renderMyTokens(tokens, onRemove) {
  const container = document.getElementById("myTokensList");
  const empty     = document.getElementById("myTokensEmpty");

  container.querySelectorAll(".my-token-row").forEach(el => el.remove());

  if (!tokens.length) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  tokens.forEach(t => {
    const row = document.createElement("div");
    row.className = "my-token-row";
    row.dataset.address = t.address.toLowerCase();

    const balanceText = t.balance !== null
      ? `<span class="token-balance">${formatBalance(t.balance)} <strong>${escHtml(t.symbol)}</strong></span>`
      : `<span class="token-balance muted">Загрузка...</span>`;

    row.innerHTML = `
      <div class="my-token-row__left">
        <span class="my-token-row__symbol">${escHtml(t.symbol)}</span>
        <span class="my-token-row__name muted">${escHtml(t.name ?? t.address.slice(0, 10) + "…")}</span>
      </div>
      ${balanceText}
      <button class="btn btn--danger btn--sm" title="Удалить">✕</button>
    `;
    row.querySelector("button").addEventListener("click", () => onRemove(t.address));
    container.appendChild(row);
  });
}

export function updateTokenBalance(address, balance, symbol) {
  const row = document.querySelector(`.my-token-row[data-address="${address.toLowerCase()}"]`);
  if (!row) return;
  const cell = row.querySelector(".token-balance");
  if (cell) cell.innerHTML = `${formatBalance(balance)} <strong>${escHtml(symbol)}</strong>`;
}

export function renderManageHeirs(heirs, onRemove) {
  const container = document.getElementById("heirsManageList");
  container.innerHTML = "";
  if (!heirs.length) {
    container.innerHTML = `<p class="muted">Наследников нет</p>`;
    return;
  }
  heirs.forEach(h => {
    const row = document.createElement("div");
    row.className = "heir-row";
    row.innerHTML = `
      <input type="text" value="${escHtml(h.address)}" class="input heir-addr" readonly />
      <input type="number" value="${h.share}" class="input heir-share" style="width:100px" readonly />
      <button class="btn btn--danger btn--sm heir-remove">✕</button>
    `;
    row.querySelector(".heir-remove").addEventListener("click", () => onRemove(h.address));
    container.appendChild(row);
  });
}

export function renderManageTokens(tokenAddresses, onRemove) {
  const container = document.getElementById("willTokensList");
  container.innerHTML = "";
  if (!tokenAddresses.length) {
    container.innerHTML = `<p class="muted">Токены не добавлены</p>`;
    return;
  }
  tokenAddresses.forEach(addr => {
    const row = document.createElement("div");
    row.className = "heir-row";
    row.innerHTML = `
      <input type="text" value="${escHtml(addr)}" class="input heir-addr" readonly style="font-family:monospace;font-size:.85rem" />
      <button class="btn btn--danger btn--sm">✕</button>
    `;
    row.querySelector("button").addEventListener("click", () => onRemove(addr));
    container.appendChild(row);
  });
}

export function setActiveRole(role) {
  document.getElementById("btnRoleOwner").classList.toggle("role-btn--active", role === "owner");
  document.getElementById("btnRoleHeir").classList.toggle("role-btn--active",  role === "heir");
}

export function renderHeirWillInfo(will, expired, isHeir) {
  const el = document.getElementById("heirWillInfo");

  if (will.interval === 0) {
    el.innerHTML = `<p class="status-idle">Завещание не создано для этого адреса</p>`;
    return;
  }

  const deadline  = new Date(will.deadline * 1000).toLocaleString("ru-RU");
  const daysLeft  = Math.ceil((will.deadline - Date.now() / 1000) / 86400);
  const expiredHtml = expired
    ? `<p class="status-dead">⚠️ Таймер истёк — активы доступны для получения</p>`
    : `<p class="status-ok">✅ Владелец активен — осталось ${daysLeft} дн. (до ${deadline})</p>`;

  const heirHtml = isHeir
    ? `<p style="color:#22c55e;font-weight:600">✅ Вы являетесь наследником</p>`
    : `<p style="color:#ef4444;font-weight:600">❌ Вы не являетесь наследником</p>`;

  const heirsList = will.heirs
    .map(h => `${h.address.slice(0, 6)}…${h.address.slice(-4)} (${h.share}%)`)
    .join(", ") || "—";

  el.innerHTML = `
    ${expiredHtml}
    ${heirHtml}
    <p style="margin-top:.5rem">Наследники: <span class="muted">${heirsList}</span></p>
  `;
}

export function renderHeirTokens(tokens, onClaim) {
  const container = document.getElementById("heirTokensList");
  container.innerHTML = "";

  if (!tokens.length) {
    container.innerHTML = `<p class="muted">Нет токенов для отображения</p>`;
    return;
  }

  tokens.forEach(t => {
    const row = document.createElement("div");
    row.className = "my-token-row";
    row.dataset.address = t.address.toLowerCase();

    const balanceHtml = t.ownerBalance !== null
      ? `<span class="token-balance">${formatBalance(t.ownerBalance)} <strong>${escHtml(t.symbol)}</strong></span>`
      : `<span class="token-balance muted">—</span>`;

    const actionHtml = buildClaimAction(t.status);

    row.innerHTML = `
      <div class="my-token-row__left">
        <span class="my-token-row__symbol">${escHtml(t.symbol)}</span>
        <span class="my-token-row__name muted">${escHtml(t.name)}</span>
      </div>
      ${balanceHtml}
      <div class="heir-action">${actionHtml}</div>
    `;

    if (t.status === "claimable") {
      row.querySelector(".btn-claim").addEventListener("click", () => onClaim(t.address));
    }

    container.appendChild(row);
  });
}

function buildClaimAction(status) {
  switch (status) {
    case "loading":          return `<span class="muted">Загрузка…</span>`;
    case "claimable":        return `<button class="btn btn--primary btn--sm btn-claim">Получить</button>`;
    case "claimed":          return `<span style="color:#22c55e;font-weight:600">✅ Получено</span>`;
    case "not_expired":      return `<span class="muted">Таймер не истёк</span>`;
    case "not_heir":         return `<span class="muted">Не наследник</span>`;
    default:                 return `<span class="muted">—</span>`;
  }
}

export function notify(message, isError = false) {
  const toast = document.createElement("div");
  toast.style.cssText = `
    position:fixed; bottom:1.5rem; right:1.5rem; z-index:9999;
    background:${isError ? "#ef4444" : "#22c55e"}; color:#fff;
    padding:.75rem 1.25rem; border-radius:8px; font-size:.9rem;
    box-shadow:0 4px 12px rgba(0,0,0,.4); max-width:340px;
  `;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

function escHtml(str) {
  return String(str).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}

function formatBalance(balance) {
  const n = parseFloat(balance);
  if (isNaN(n)) return balance;
  if (n === 0) return "0";
  if (n < 0.0001) return "< 0.0001";
  return n.toLocaleString("ru-RU", { maximumFractionDigits: 6 });
}
