const CONTRACT_ERRORS = {
  NotHeir:             "Вы не являетесь наследником этого завещания",
  StillAlive:          "Таймер ещё не истёк — владелец активен",
  AlreadyClaimed:      "Вы уже получили этот токен",
  InvalidHeir:         "Некорректный адрес наследника",
  InvalidShare:        "Некорректная доля наследника",
  ShareSumExceeds100:  "Сумма долей превышает 100%",
  ZeroInterval:        "Интервал не может быть равен нулю",
  HeirNotFound:        "Наследник не найден в завещании",
  NoWill:              "Завещание не создано",
  ClaimAlreadyStarted: "Изменение невозможно: получение наследства уже началось",
  InvalidToken:        "Некорректный адрес токена",
  TokenAlreadyAdded:   "Этот токен уже добавлен в завещание",
  TokenNotFound:       "Токен не найден в завещании",
  TokenNotInWill:      "Этот токен не включён в завещание",
  Unauthorized:        "Недостаточно прав",
};

export function parseContractError(err) {
  const msg = String(err?.message ?? "");

  // User rejected in MetaMask / wallet
  if (
    msg.includes("user rejected") ||
    msg.includes("User rejected") ||
    err?.code === "ACTION_REJECTED"
  ) {
    return "Транзакция отклонена пользователем";
  }

  // ethers v6 populates err.revert when error definition is in ABI
  const name = err?.revert?.name ?? err?.error?.revert?.name;
  if (name && CONTRACT_ERRORS[name]) return CONTRACT_ERRORS[name];

  // Fallback: scan message string for known error names
  for (const [errorName, translation] of Object.entries(CONTRACT_ERRORS)) {
    if (msg.includes(errorName)) return translation;
  }

  // String revert reason
  const reason = err?.reason ?? err?.error?.reason;
  if (reason) return `Ошибка контракта: ${reason}`;

  // Generic revert
  if (msg.includes("execution reverted") || msg.includes("CALL_EXCEPTION")) {
    return "Транзакция отклонена контрактом";
  }

  return msg || "Неизвестная ошибка";
}
