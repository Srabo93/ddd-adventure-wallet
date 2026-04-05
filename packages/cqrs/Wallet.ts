import { type Command } from "./commands/WalletCommands";
import {
  MoneyDeposited,
  MoneyWithdrawn,
  WalletEventType,
  WalletInitialized,
  type WalletEvents,
} from "./events/WalletEvents";
import { WalletState } from "./WalletState";

export class Wallet {
  private domainEvents: WalletEvents[] = [];
  private state: WalletState;

  constructor(events: WalletEvents[]) {
    this.state = new WalletState();
    events.forEach((event) => {
      this.state.apply(event);
    });
  }

  execute(cmd: Command): void {
    const event = this.createEvent(cmd);
    this.state.apply(event);
    this.domainEvents.push(event);
  }

  get version(): number {
    return this.state.version;
  }

  getUncommitedEvents(): WalletEvents[] {
    return this.domainEvents;
  }

  markAsCommited(): void {
    this.domainEvents = [];
  }

  private createEvent(cmd: Command): WalletEvents {
    switch (cmd.type) {
      case WalletEventType.WalletInitialized: {
        const c = cmd;
        return new WalletInitialized(
          WalletEventType.WalletInitialized,
          c.walletId,
          1,
          0,
          new Date(),
        );
      }
      case WalletEventType.MoneyDeposited: {
        const c = cmd;
        return new MoneyDeposited(
          WalletEventType.MoneyDeposited,
          this.state.walletID,
          this.state.version + 1,
          c.deposit,
          new Date(),
        );
      }
      case WalletEventType.MoneyWithdrawn: {
        const c = cmd;
        return new MoneyWithdrawn(
          WalletEventType.MoneyWithdrawn,
          this.state.walletID,
          this.state.version + 1,
          c.withdraw,
          new Date(),
        );
      }
      default:
        throw Error(`CMD ${cmd} is unknown`);
    }
  }
}
