import {
  DepositMoney,
  InitializeWallet,
  WithdrawMoney,
} from "./commands/WalletCommands";
import { append, getAllEvents } from "./event-store/repository";
import { pg } from "./event-store/db";
import { Wallet } from "./Wallet";

const WALLET_ID = "main-wallet";

async function main() {
  try {
    let events = await getAllEvents(WALLET_ID);

    if (events.length === 0) {
      const wallet = new Wallet([]);
      wallet.execute(new InitializeWallet({ walletId: WALLET_ID }));
      await append(wallet.getUncommitedEvents(), 0);
      wallet.markAsCommited();
      events = await getAllEvents(WALLET_ID);
    }

    const wallet = new Wallet(events);
    const originalVersion = wallet.version;

    wallet.execute(new DepositMoney({ deposit: 500 }));
    wallet.execute(new WithdrawMoney({ withdraw: 300 }));
    await append(wallet.getUncommitedEvents(), originalVersion);
    wallet.markAsCommited();
    console.log("Executed deposit and withdraw");
  } finally {
    await pg.end();
  }
}

main();
