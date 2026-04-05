import { describe, it, expect, beforeEach } from "bun:test";
import { WalletState } from "./WalletState";
import {
  WalletInitialized,
  MoneyDeposited,
  MoneyWithdrawn,
  WalletEventType,
} from "./events/WalletEvents";

const WALLET_ID = "wallet-123";
const BASE_TIMESTAMP = new Date("2024-01-01T10:00:00Z");

function createInitializedEvent(
  walletId: string = WALLET_ID,
  timestamp: Date = BASE_TIMESTAMP
): WalletInitialized {
  return new WalletInitialized(
    WalletEventType.WalletInitialized,
    walletId,
    1,
    0,
    timestamp
  );
}

function createDepositedEvent(
  amount: number,
  version: number = 2,
  timestamp: Date = BASE_TIMESTAMP
): MoneyDeposited {
  return new MoneyDeposited(
    WalletEventType.MoneyDeposited,
    WALLET_ID,
    version,
    amount,
    timestamp
  );
}

function createWithdrawnEvent(
  amount: number,
  version: number = 2,
  timestamp: Date = BASE_TIMESTAMP
): MoneyWithdrawn {
  return new MoneyWithdrawn(
    WalletEventType.MoneyWithdrawn,
    WALLET_ID,
    version,
    amount,
    timestamp
  );
}

describe("WalletState", () => {
  let walletState: WalletState;

  beforeEach(() => {
    walletState = new WalletState();
  });

  describe("WalletInitialized", () => {
    it("should initialize wallet with correct properties", () => {
      const event = createInitializedEvent();
      walletState.apply(event);

      expect(walletState.walletID).toBe(WALLET_ID);
      expect(walletState.version).toBe(1);
      expect(walletState.balance).toBe(0);
      expect(walletState.walletInitializedAt).toEqual(BASE_TIMESTAMP);
      expect(walletState.withdrawlLast24h).toBe(0);
      expect(walletState.lastWithdrawDate.getTime()).toBe(0);
      expect(walletState.lastDepositDate.getTime()).toBe(0);
    });
  });

  describe("Rule #1: Balance cannot go negative", () => {
    it("should allow withdrawal when balance is sufficient", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(1000));
      
      const withdrawEvent = createWithdrawnEvent(500, 3);
      walletState.apply(withdrawEvent);

      expect(walletState.balance).toBe(500);
    });

    it("should throw when withdrawal exceeds balance", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(100));

      expect(() => {
        walletState.apply(createWithdrawnEvent(101));
      }).toThrow("Balance is not allowed to be negative");
    });

    it("should allow withdrawal that leaves balance at zero", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(500));

      walletState.apply(createWithdrawnEvent(500));

      expect(walletState.balance).toBe(0);
    });
  });

  describe("Rule #2: Minimum deposit $1", () => {
    it("should accept deposit of exactly $1", () => {
      walletState.apply(createInitializedEvent());
      
      walletState.apply(createDepositedEvent(1));

      expect(walletState.balance).toBe(1);
    });

    it("should accept deposit above $1", () => {
      walletState.apply(createInitializedEvent());
      
      walletState.apply(createDepositedEvent(100));

      expect(walletState.balance).toBe(100);
    });

    it("should reject deposit of $0", () => {
      walletState.apply(createInitializedEvent());
      
      expect(() => {
        walletState.apply(createDepositedEvent(0));
      }).toThrow("Deposit amount minimum is 1$");
    });

    it("should reject negative deposit", () => {
      walletState.apply(createInitializedEvent());
      
      expect(() => {
        walletState.apply(createDepositedEvent(-100));
      }).toThrow("Deposit amount minimum is 1$");
    });

    it("should reject deposit of $0.99", () => {
      walletState.apply(createInitializedEvent());
      
      expect(() => {
        walletState.apply(createDepositedEvent(0.99));
      }).toThrow("Deposit amount minimum is 1$");
    });
  });

  describe("Rule #3: Maximum deposit per transaction $50,000", () => {
    it("should accept deposit of exactly $50,000", () => {
      walletState.apply(createInitializedEvent());
      
      walletState.apply(createDepositedEvent(50_000));

      expect(walletState.balance).toBe(50_000);
    });

    it("should accept deposit below $50,000", () => {
      walletState.apply(createInitializedEvent());
      
      walletState.apply(createDepositedEvent(49_999));

      expect(walletState.balance).toBe(49_999);
    });

    it("should reject deposit exceeding $50,000", () => {
      walletState.apply(createInitializedEvent());
      
      expect(() => {
        walletState.apply(createDepositedEvent(50_001));
      }).toThrow("Single deposit cannot exceed 50k$");
    });

    it("should reject deposit of $100,000", () => {
      walletState.apply(createInitializedEvent());
      
      expect(() => {
        walletState.apply(createDepositedEvent(100_000));
      }).toThrow("Single deposit cannot exceed 50k$");
    });
  });

  describe("Rule #4: Maximum withdrawal per transaction $10,000", () => {
    it("should accept withdrawal of exactly $10,000", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));
      
      walletState.apply(createWithdrawnEvent(10_000, 3));

      expect(walletState.balance).toBe(40_000);
    });

    it("should accept withdrawal below $10,000", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));
      
      walletState.apply(createWithdrawnEvent(9_999, 3));

      expect(walletState.balance).toBe(40_001);
    });

    it("should reject withdrawal exceeding $10,000", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));
      
      expect(() => {
        walletState.apply(createWithdrawnEvent(10_001, 3));
      }).toThrow("Maximum withdraw per transaction is 10k$");
    });

    it("should reject withdrawal of $20,000", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));
      
      expect(() => {
        walletState.apply(createWithdrawnEvent(20_000, 3));
      }).toThrow("Maximum withdraw per transaction is 10k$");
    });
  });

  describe("Rule #5: Daily withdrawal limit $20,000 in 24 hours", () => {
    it("should allow total withdrawals up to $20,000 within 24h", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));

      const t1 = new Date("2024-01-01T10:00:00Z");
      walletState.apply(createWithdrawnEvent(10_000, 2, t1));

      const t2 = new Date("2024-01-01T15:00:00Z");
      walletState.apply(createWithdrawnEvent(10_000, 3, t2));

      expect(walletState.balance).toBe(30_000);
      expect(walletState.withdrawlLast24h).toBe(20_000);
    });

    it("should reject when 24h withdrawals exceed $20,000", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));

      const t1 = new Date("2024-01-01T10:00:00Z");
      walletState.apply(createWithdrawnEvent(10_000, 2, t1));

      const t2 = new Date("2024-01-01T12:00:00Z");
      walletState.apply(createWithdrawnEvent(10_000, 3, t2));

      const t3 = new Date("2024-01-01T15:00:00Z");
      expect(() => {
        walletState.apply(createWithdrawnEvent(1, 4, t3));
      }).toThrow("Withdraw within 24h crossed limit of 20k$");
    });

    it("should reject when cumulative 24h withdrawals exceed limit", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));

      const t1 = new Date("2024-01-01T10:00:00Z");
      walletState.apply(createWithdrawnEvent(10_000, 2, t1));

      const t2 = new Date("2024-01-01T12:00:00Z");
      walletState.apply(createWithdrawnEvent(10_000, 3, t2));

      const t3 = new Date("2024-01-01T15:00:00Z");
      expect(() => {
        walletState.apply(createWithdrawnEvent(1, 4, t3));
      }).toThrow("Withdraw within 24h crossed limit of 20k$");
    });

    it("should reset 24h counter after 24h window passes", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));

      const t1 = new Date("2024-01-01T10:00:00Z");
      walletState.apply(createWithdrawnEvent(8_000, 2, t1));

      const t2 = new Date("2024-01-02T10:00:01Z");
      walletState.apply(createWithdrawnEvent(10_000, 3, t2));

      expect(walletState.balance).toBe(32_000);
      expect(walletState.withdrawlLast24h).toBe(10_000);
    });

    it("should allow full $10,000 withdrawal after 24h (second transaction)", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));

      const t1 = new Date("2024-01-01T10:00:00Z");
      walletState.apply(createWithdrawnEvent(8_000, 2, t1));

      const t2 = new Date("2024-01-02T10:00:01Z");
      walletState.apply(createWithdrawnEvent(10_000, 3, t2));

      expect(walletState.balance).toBe(32_000);
    });

    it("should allow new withdrawals after 24h window resets", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));

      const t1 = new Date("2024-01-01T10:00:00Z");
      walletState.apply(createWithdrawnEvent(10_000, 2, t1));

      const t2 = new Date("2024-01-02T10:00:00Z");
      walletState.apply(createWithdrawnEvent(10_000, 3, t2));

      expect(walletState.withdrawlLast24h).toBe(10_000);
    });

    it("should track withdrawals across multiple transactions within 24h", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));

      const t1 = new Date("2024-01-01T10:00:00Z");
      walletState.apply(createWithdrawnEvent(5_000, 2, t1));

      const t2 = new Date("2024-01-01T12:00:00Z");
      walletState.apply(createWithdrawnEvent(5_000, 3, t2));

      const t3 = new Date("2024-01-01T14:00:00Z");
      walletState.apply(createWithdrawnEvent(5_000, 4, t3));

      const t4 = new Date("2024-01-01T16:00:00Z");
      walletState.apply(createWithdrawnEvent(5_000, 5, t4));

      expect(walletState.withdrawlLast24h).toBe(20_000);
      expect(walletState.balance).toBe(30_000);
    });

    it("should reject 5th withdrawal of $5,000 within 24h", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));

      const t1 = new Date("2024-01-01T10:00:00Z");
      walletState.apply(createWithdrawnEvent(5_000, 2, t1));

      const t2 = new Date("2024-01-01T12:00:00Z");
      walletState.apply(createWithdrawnEvent(5_000, 3, t2));

      const t3 = new Date("2024-01-01T14:00:00Z");
      walletState.apply(createWithdrawnEvent(5_000, 4, t3));

      const t4 = new Date("2024-01-01T16:00:00Z");
      walletState.apply(createWithdrawnEvent(5_000, 5, t4));

      const t5 = new Date("2024-01-01T18:00:00Z");
      expect(() => {
        walletState.apply(createWithdrawnEvent(5_000, 6, t5));
      }).toThrow("Withdraw within 24h crossed limit of 20k$");
    });

    it("should correctly update lastWithdrawDate after each withdrawal", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(50_000));

      const t1 = new Date("2024-01-01T10:00:00Z");
      walletState.apply(createWithdrawnEvent(1_000, 2, t1));
      expect(walletState.lastWithdrawDate).toEqual(t1);

      const t2 = new Date("2024-01-01T12:00:00Z");
      walletState.apply(createWithdrawnEvent(1_000, 3, t2));
      expect(walletState.lastWithdrawDate).toEqual(t2);
    });
  });

  describe("Version tracking", () => {
    it("should increment version on each event", () => {
      walletState.apply(createInitializedEvent());
      expect(walletState.version).toBe(1);

      walletState.apply(createDepositedEvent(100, 2));
      expect(walletState.version).toBe(2);

      walletState.apply(createDepositedEvent(100, 3));
      expect(walletState.version).toBe(3);
    });
  });

  describe("Multiple operations sequence", () => {
    it("should handle deposit and withdrawal sequence correctly", () => {
      walletState.apply(createInitializedEvent());
      walletState.apply(createDepositedEvent(10_000));
      expect(walletState.balance).toBe(10_000);

      walletState.apply(createWithdrawnEvent(5_000, 3));
      expect(walletState.balance).toBe(5_000);

      walletState.apply(createDepositedEvent(3_000, 4));
      expect(walletState.balance).toBe(8_000);
    });

    it("should handle full wallet lifecycle", () => {
      walletState.apply(createInitializedEvent());
      expect(walletState.balance).toBe(0);

      walletState.apply(createDepositedEvent(1_000));
      expect(walletState.balance).toBe(1_000);

      walletState.apply(createDepositedEvent(500));
      expect(walletState.balance).toBe(1_500);

      walletState.apply(createWithdrawnEvent(500));
      expect(walletState.balance).toBe(1_000);
    });
  });

  describe("lastDepositDate tracking", () => {
    it("should update lastDepositDate on each deposit", () => {
      walletState.apply(createInitializedEvent());

      const t1 = new Date("2024-01-01T10:00:00Z");
      walletState.apply(createDepositedEvent(1_000, 2, t1));
      expect(walletState.lastDepositDate).toEqual(t1);

      const t2 = new Date("2024-01-01T12:00:00Z");
      walletState.apply(createDepositedEvent(500, 3, t2));
      expect(walletState.lastDepositDate).toEqual(t2);
    });
  });
});
