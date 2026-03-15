import { WalletEventType } from "../events/WalletEvents";

export class InitializeWallet {
  readonly type = WalletEventType.WalletInitialized;
  walletId: string;
  constructor(params: { walletId: string }) {
    this.walletId = params.walletId;
  }
}
export class WithdrawMoney {
  readonly type = WalletEventType.MoneyWithdrawn;
  withdraw: number;
  constructor(params: { withdraw: number }) {
    this.withdraw = params.withdraw;
  }
}
export class DepositMoney {
  readonly type = WalletEventType.MoneyDeposited;
  deposit: number;
  constructor(params: { deposit: number }) {
    this.deposit = params.deposit;
  }
}

export type Command = InitializeWallet | WithdrawMoney | DepositMoney;
