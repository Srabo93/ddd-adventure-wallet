import {
  describe,
  it,
  expect,
  beforeEach,
  beforeAll,
  afterAll,
} from "bun:test";
import { append, getAllEvents, getLatestVersion } from "./repository";
import { pg } from "./db";
import { Wallet } from "../Wallet";
import { InitializeWallet, DepositMoney } from "../commands/WalletCommands";

const TEST_WALLET_ID = "test-wallet-append";

describe("append function", () => {
  beforeAll(async () => {
    await pg`delete from wallet_events where aggregate_id = ${TEST_WALLET_ID}`;
  });

  afterAll(async () => {
    await pg`delete from wallet_events where aggregate_id = ${TEST_WALLET_ID}`;
    await pg.end();
  });

  beforeEach(async () => {
    await pg`delete from wallet_events where aggregate_id = ${TEST_WALLET_ID}`;
  });

  describe("optimistic locking", () => {
    it("should throw when latestVersion > originalVersion (concurrent modification)", async () => {
      // First initialize wallet
      const wallet = new Wallet([]);
      wallet.execute(new InitializeWallet({ walletId: TEST_WALLET_ID }));
      await append(wallet.getUncommitedEvents(), 0);
      wallet.markAsCommited();

      // Load events - version is now 1 in DB
      const events = await getAllEvents(TEST_WALLET_ID);

      // Another user loads wallet at version 1
      const wallet3 = new Wallet(events);

      // Meanwhile, version 2 was committed (we simulate by passing originalVersion = 1)
      wallet3.execute(new DepositMoney({ deposit: 200 }));

      // Try to append with originalVersion = 1 when latest in DB is 1
      // This should succeed (no conflict)
      await append(wallet3.getUncommitedEvents(), 1);

      // Now try again with originalVersion = 1 when latest is 2
      // This should fail with optimistic lock
      const events2 = await getAllEvents(TEST_WALLET_ID);
      const wallet4 = new Wallet(events2);
      wallet4.execute(new DepositMoney({ deposit: 300 }));

      await expect(append(wallet4.getUncommitedEvents(), 1)).rejects.toThrow(
        "Optimistic lock failure",
      );
    });

    it("should succeed when latestVersion equals originalVersion", async () => {
      const wallet = new Wallet([]);
      wallet.execute(new InitializeWallet({ walletId: TEST_WALLET_ID }));
      await append(wallet.getUncommitedEvents(), 0);
      wallet.markAsCommited();

      const events = await getAllEvents(TEST_WALLET_ID);
      const loadedWallet = new Wallet(events);
      const originalVersion = loadedWallet.version;

      loadedWallet.execute(new DepositMoney({ deposit: 100 }));

      await expect(
        append(loadedWallet.getUncommitedEvents(), originalVersion),
      ).resolves.toBeUndefined();
    });

    it("should succeed when originalVersion is higher than latestVersion", async () => {
      const wallet = new Wallet([]);
      wallet.execute(new InitializeWallet({ walletId: TEST_WALLET_ID }));
      await append(wallet.getUncommitedEvents(), 0);
      wallet.markAsCommited();

      const events = await getAllEvents(TEST_WALLET_ID);
      const wallet2 = new Wallet(events);
      wallet2.execute(new DepositMoney({ deposit: 100 }));

      await expect(
        append(wallet2.getUncommitedEvents(), 999),
      ).resolves.toBeUndefined();
    });
  });

  describe("empty events", () => {
    it("should handle empty events array", async () => {
      await expect(append([], 0)).resolves.toBeUndefined();
    });
  });

  describe("version increment", () => {
    it("should increment version correctly when appending multiple events", async () => {
      const wallet = new Wallet([]);
      wallet.execute(new InitializeWallet({ walletId: TEST_WALLET_ID }));
      wallet.execute(new DepositMoney({ deposit: 100 }));

      await append(wallet.getUncommitedEvents(), 0);
      wallet.markAsCommited();

      const latestVersion = await getLatestVersion(TEST_WALLET_ID);
      expect(latestVersion).toBe(2);
    });
  });
});
