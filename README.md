# Wallet DDD Examples

A monorepo demonstrating three different Domain-Driven Design architecture patterns:

1. **CQRS + Event Sourcing** - Commands and queries separated, state derived from events
2. **Ports & Adapters (Hexagonal)** - Domain isolated from infrastructure via interfaces
3. **Active Record** - Entity knows how to persist itself

## Business Rules (Applied to All)

All three implementations enforce these 5 business rules:

1. **Balance cannot go negative** - Wallet balance must always be >= 0
2. **Minimum deposit: $1** - Deposits below $1 are rejected
3. **Maximum deposit per transaction: $50,000** - Single deposit cannot exceed $50k
4. **Maximum withdrawal per transaction: $10,000** - Single withdrawal cannot exceed $10k
5. **Daily withdrawal limit: $20,000** - Total withdrawals in 24h cannot exceed $20k

## Architecture Comparison

| Aspect              | CQRS + Event Sourced        | Ports & Adapters               | Active Record        |
| ------------------- | --------------------------- | ------------------------------ | -------------------- |
| **State Storage**   | Derived from event history  | Single snapshot                | Single snapshot      |
| **History**         | Full audit trail (events)   | Optional                       | Optional             |
| **Domain Coupling** | Pure domain, no persistence | Pure domain via ports          | Entity has `.save()` |
| **Testing**         | Mock event store            | Mock repository                | In-memory DB         |
| **Complexity**      | Highest                     | Medium                         | Lowest               |
| **Use Case**        | Audit, temporal queries     | Frameworks, clean architecture | Rails-like, fast dev |

---

## 1. CQRS + Event Sourcing

### Philosophy

Everything is an event. The current state is derived by replaying all past events.

### Data Flow

```
User Action → Command → Event Store (append-only) → Projection → Query Result
```

### Structure

```
cqrs-event-sourced/
├── commands/
│   ├── DepositMoney.ts      # Validates, creates event
│   └── WithdrawMoney.ts
├── events/
│   ├── MoneyDeposited.ts    # Immutable event
│   └── MoneyWithdrawn.ts
├── event-store/
│   └── SqliteEventStore.ts  # Appends JSON events
├── projections/
│   ├── WalletBalanceProjection.ts   # Materialized: walletId → balance
│   └── WalletHistoryProjection.ts    # Materialized: walletId → events
├── queries/
│   ├── GetBalance.ts
│   └── GetHistory.ts
└── index.ts                 # CLI demo
```

### Example Flow (Deposit $100)

1. `DepositMoney` command validates input, creates `MoneyDeposited` event
2. Event stored: `{ type: 'MoneyDeposited', payload: { amount: 100, timestamp: ... } }`
3. Projection rebuilds: balance = sum(all deposits) - sum(all withdrawals)
4. Query reads from projection (fast read)

---

## 2. Ports & Adapters (Hexagonal)

### Philosophy

Domain has zero infrastructure knowledge. Ports (interfaces) define boundaries. Adapters implement them.

### Data Flow

```
User → Application Service → Domain (pure) → Repository Port → SQLite Adapter
```

### Structure

```
ports-adapters/
├── domain/
│   ├── entities/
│   │   └── Wallet.ts        # Pure class, NO DB imports
│   ├── value-objects/
│   │   └── Money.ts
│   └── services/
│       └── WalletService.ts # Domain logic
├── ports/
│   ├── WalletRepository.ts   # Interface only
│   └── EventPublisher.ts
├── adapters/
│   └── sqlite/
│       └── SqliteWalletRepository.ts  # Implements port
├── application/
│   └── DepositMoneyUseCase.ts # Orchestrates via DI
└── index.ts                   # CLI demo
```

### Example Flow (Deposit $100)

1. `DepositMoneyUseCase` receives request
2. Injects `WalletRepository` (implementation injected via DI)
3. `wallet = repository.findById(id)`
4. `wallet.deposit(money)` - pure domain logic
5. `repository.save(wallet)` - adapter handles SQL

---

## 3. Active Record

### Philosophy

Entity knows how to save itself. Similar to Rails/Eloquent models.

### Data Flow

```
User → Service → Wallet.save() (entity contains SQL)
```

### Structure

```
active-record/
├── models/
│   └── Wallet.ts        # extends Base, has .save(), .find()
├── database/
│   └── schema.ts        # Creates tables
├── services/
│   └── WalletService.ts # Uses Wallet.find(), .save()
└── index.ts             # CLI demo
```

### Example Flow (Deposit $100)

```typescript
const wallet = await Wallet.find(id);
wallet.deposit(100);
await wallet.save(); // Entity knows SQL
```

Each example demonstrates:

- Creating a wallet
- Depositing money (validates rules)
- Withdrawing money (validates rules)
- Checking balance
- Viewing transaction history
