import { pg } from "./db";
import {
  MoneyDeposited,
  MoneyWithdrawn,
  WalletEventType,
  WalletInitialized,
  type WalletEvents,
} from "../events/WalletEvents";
import {
  WalletBalanceProjection,
  WalletHistoryProjection,
} from "../projections/Projections";

export class WalletRepository {
  private balanceProjection = new WalletBalanceProjection();
  private historyProjection = new WalletHistoryProjection();

  constructor() {}

  serializePayload(event: WalletEvents) {
    switch (event.type) {
      case WalletEventType.WalletInitialized:
        return { balance: event.balance };
      case WalletEventType.MoneyDeposited:
        return { amount: event.amount };
      case WalletEventType.MoneyWithdrawn:
        return { withdraw: event.withdraw };
    }
  }

  deserializeEvent(row: {
    event_type: string;
    occured_at: string;
    aggregate_id: string;
    version: number;
    payload: {
      balance?: number;
      amount?: number;
      withdraw?: number;
    };
  }) {
    const { event_type, occured_at, aggregate_id, version, payload } = row;
    const timestamp = new Date(occured_at);

    switch (event_type) {
      case WalletEventType.WalletInitialized:
        return new WalletInitialized(
          event_type,
          aggregate_id,
          version,
          payload.balance,
          timestamp,
        );

      case WalletEventType.MoneyDeposited:
        return new MoneyDeposited(
          event_type,
          aggregate_id,
          version,
          payload.amount!,
          timestamp,
        );

      case WalletEventType.MoneyWithdrawn:
        return new MoneyWithdrawn(
          event_type,
          aggregate_id,
          version,
          payload.withdraw!,
          timestamp,
        );

      default:
        throw new Error(`Unknown event type ${event_type}`);
    }
  }

  async append(events: WalletEvents[], originalVersion: number) {
    if (events.length === 0) return;

    const firstEvent = events[0];
    if (!firstEvent) return;

    const aggregateId = firstEvent.aggregateId;
    const latestVersion = await this.getLatestVersion(aggregateId);

    if (latestVersion > originalVersion) {
      throw new Error(
        `Optimistic lock failure: expected version ${originalVersion}, but found ${latestVersion}`,
      );
    }

    const expectedVersion = latestVersion + 1;
    if (firstEvent.version !== expectedVersion) {
      throw new Error(
        `Version mismatch: first new event should have version ${expectedVersion}, but got ${firstEvent.version}`,
      );
    }

    await pg.begin(async (sql) => {
      for (const event of events) {
        const payload = this.serializePayload(event);
        await sql`
        INSERT INTO wallet_events (occured_at, event_type, aggregate_id, version, payload)
        VALUES (${event.timestamp.toISOString()}, ${event.type}, ${event.aggregateId}, ${event.version}, ${payload})
      `;

        const historyRecord = this.historyProjection.apply(event);
        await sql`
        INSERT INTO wallet_history_projection (wallet_id, event_type, amount, occured_at)
        VALUES (${historyRecord.wallet_id}, ${historyRecord.event_type}, ${historyRecord.amount}, ${historyRecord.occured_at.toISOString()})
      `;
      }

      if (events.length > 0) {
        const lastEvent = events[events.length - 1];
        if (lastEvent) {
          const { walletId, balanceDelta, version } = this.balanceProjection.getDelta(lastEvent);

          const currentRows = await sql`select balance from wallet_balance_projection where wallet_id = ${walletId}`;
          const currentBalance = currentRows[0]?.balance ?? 0;
          const newBalance = currentBalance + balanceDelta;

          await sql`
          INSERT INTO wallet_balance_projection (wallet_id, balance, version)
          VALUES (${walletId}, ${newBalance}, ${version})
          ON CONFLICT (wallet_id) DO UPDATE SET balance = ${newBalance}, version = ${version}
        `;
        }
      }
    });
  }

  async getAllEvents(aggregateId: string) {
    const rows = await pg`
    select event_type, occured_at, aggregate_id, version, payload 
    from wallet_events 
    where aggregate_id = ${aggregateId}
    order by version asc
  `;
    return rows.map(this.deserializeEvent);
  }

  async getLatestVersion(aggregateId: string): Promise<number> {
    const result = await pg`
    select max(version) as version from wallet_events 
    where aggregate_id = ${aggregateId}
  `;
    return result[0]?.version ?? 0;
  }

  async getBalance(walletId: string): Promise<number> {
    const rows = await pg`
    select balance from wallet_balance_projection 
    where wallet_id = ${walletId}
  `;
    if (rows.length === 0) {
      return this.rebuildBalanceFromEvents(walletId);
    }
    return rows[0].balance;
  }

  async getHistory(walletId: string) {
    const rows = await pg`
    select id, wallet_id, event_type, amount, occured_at 
    from wallet_history_projection 
    where wallet_id = ${walletId}
    order by occured_at asc
  `;
    if (rows.length === 0) {
      return this.rebuildHistoryFromEvents(walletId);
    }
    return rows;
  }

  private async rebuildBalanceFromEvents(walletId: string): Promise<number> {
    const events = await this.getAllEvents(walletId);
    let balance = 0;
    for (const event of events) {
      const { balanceDelta } = this.balanceProjection.getDelta(event as WalletEvents);
      balance += balanceDelta;
    }
    return balance;
  }

  private async rebuildHistoryFromEvents(walletId: string) {
    const events = await this.getAllEvents(walletId);
    return events.map((event: WalletEvents) => ({
      wallet_id: event.aggregateId,
      event_type: event.type,
      amount: event.type === WalletEventType.MoneyDeposited
        ? (event as MoneyDeposited).amount
        : event.type === WalletEventType.MoneyWithdrawn
          ? (event as MoneyWithdrawn).withdraw
          : 0,
      occured_at: event.timestamp,
    }));
  }
}
