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

    const wallet = new Wallet(events);
    const originalVersion = wallet.version;

    wallet.execute(new DepositMoney({ deposit: 500 }));
    wallet.execute(new WithdrawMoney({ withdraw: 300 }));
    await append(wallet.getUncommitedEvents(), 50, WALLET_ID);
    wallet.markAsCommited();
    console.log("Withdraw executed");
  } finally {
    await pg.end();
  }
}

main();
