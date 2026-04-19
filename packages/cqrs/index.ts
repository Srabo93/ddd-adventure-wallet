import {
  DepositMoney,
  InitializeWallet,
  WithdrawMoney,
} from "./commands/WalletCommands";
import { WalletRepository } from "./event-store/repository";
import { pg } from "./event-store/db";
import { Wallet } from "./Wallet";

const WALLET_ID = "main-wallet";
const repository = new WalletRepository();

async function main() {
  try {
    let events = await repository.getAllEvents(WALLET_ID);

    if (events.length === 0) {
      const wallet = new Wallet([]);
      wallet.execute(new InitializeWallet({ walletId: WALLET_ID }));
      await repository.append(wallet.getUncommitedEvents(), 0);
      wallet.markAsCommited();
      events = await repository.getAllEvents(WALLET_ID);
    }

    let wallet = new Wallet(events);
    const originalVersion = wallet.version;

    wallet.execute(new DepositMoney({ deposit: 500 }));
    wallet.execute(new WithdrawMoney({ withdraw: 300 }));
    await repository.append(wallet.getUncommitedEvents(), originalVersion);
    wallet.markAsCommited();
    console.log("Executed deposit and withdraw");

    const balance = await repository.getBalance(WALLET_ID);
    console.log("Balance from projection:", balance);

    const history = await repository.getHistory(WALLET_ID);
    console.log("History from projection:", history);
  } finally {
    await pg.end();
  }
}

main();