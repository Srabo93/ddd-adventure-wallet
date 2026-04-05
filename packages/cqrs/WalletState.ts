import { WalletEventType, type WalletEvents } from "./events/WalletEvents";

export class WalletState {
  public walletID: string = "";
  public version: number = 0;
  public balance: number = 0;
  public walletInitializedAt: Date = new Date(0);
  public lastWithdrawDate: Date = new Date(0);
  public withdrawlLast24h: number = 0;
  public lastDepositDate: Date = new Date(0);

  apply(event: WalletEvents): void {
    if (event.type !== WalletEventType.WalletInitialized && !this.walletID) {
      throw new Error("Wallet not initialized - cannot apply event");
    }
    switch (event.type) {
      case WalletEventType.WalletInitialized: {
        this.walletID = event.aggregateId;
        this.version = event.version;
        this.balance = event.balance;
        this.walletInitializedAt = event.timestamp;
        this.withdrawlLast24h = 0;
        this.lastWithdrawDate = new Date(0);
        this.lastDepositDate = new Date(0);
        break;
      }
      case WalletEventType.MoneyWithdrawn: {
        if (this.balance - event.withdraw < 0) {
          throw Error("Balance is not allowed to be negative");
        }
        if (event.withdraw > 10_000) {
          throw Error("Maximum withdraw per transaction is 10k$");
        }
        const hoursSinceLastWithdraw =
          (event.timestamp.getTime() - this.lastWithdrawDate.getTime()) /
          (1000 * 60 * 60);

        if (hoursSinceLastWithdraw < 24) {
          if (this.withdrawlLast24h + event.withdraw > 20_000) {
            throw Error("Withdraw within 24h crossed limit of 20k$");
          }
          this.withdrawlLast24h += event.withdraw;
        } else {
          this.withdrawlLast24h = event.withdraw;
        }

        this.walletID = event.aggregateId;
        this.version = event.version;
        this.balance = this.balance - event.withdraw;
        this.lastWithdrawDate = event.timestamp;
        break;
      }
      case WalletEventType.MoneyDeposited: {
        if (event.amount < 1) {
          throw Error("Deposit amount minimum is 1$");
        }
        if (event.amount > 50_000) {
          throw new Error("Single deposit cannot exceed 50k$");
        }
        this.walletID = event.aggregateId;
        this.version = event.version;
        this.balance = this.balance + event.amount;
        this.lastDepositDate = event.timestamp;
        break;
      }
      default:
        event as unknown;
    }
  }
}
