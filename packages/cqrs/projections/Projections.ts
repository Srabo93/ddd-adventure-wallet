import {
  WalletEventType,
  WalletInitialized,
  MoneyDeposited,
  MoneyWithdrawn,
  type WalletEvents,
} from "../events/WalletEvents";

export interface BalanceProjectionRow {
  wallet_id: string;
  balance: number;
  version: number;
}

export interface HistoryProjectionRow {
  id: number;
  wallet_id: string;
  event_type: string;
  amount: number | null;
  occured_at: Date;
}

function isWalletInitialized(e: WalletEvents): e is WalletInitialized {
  return e.type === WalletEventType.WalletInitialized;
}

function isMoneyDeposited(e: WalletEvents): e is MoneyDeposited {
  return e.type === WalletEventType.MoneyDeposited;
}

function isMoneyWithdrawn(e: WalletEvents): e is MoneyWithdrawn {
  return e.type === WalletEventType.MoneyWithdrawn;
}

export class WalletBalanceProjection {
  getDelta(event: WalletEvents): { walletId: string; balanceDelta: number; version: number } {
    const walletId = event.aggregateId;
    const version = event.version;
    let balanceDelta = 0;

    if (isWalletInitialized(event)) {
      balanceDelta = 0;
    } else if (isMoneyDeposited(event)) {
      balanceDelta = event.amount;
    } else if (isMoneyWithdrawn(event)) {
      balanceDelta = -event.withdraw;
    }

    return { walletId, balanceDelta, version };
  }
}

export class WalletHistoryProjection {
  apply(event: WalletEvents): {
    wallet_id: string;
    event_type: string;
    amount: number | null;
    occured_at: Date;
  } {
    let amount: number | null = null;

    if (isWalletInitialized(event)) {
      amount = 0;
    } else if (isMoneyDeposited(event)) {
      amount = event.amount;
    } else if (isMoneyWithdrawn(event)) {
      amount = event.withdraw;
    }

    return {
      wallet_id: event.aggregateId,
      event_type: event.type,
      amount,
      occured_at: event.timestamp,
    };
  }
}