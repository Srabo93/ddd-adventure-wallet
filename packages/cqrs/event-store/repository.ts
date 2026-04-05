import { pg } from "./db";
import {
  MoneyDeposited,
  MoneyWithdrawn,
  WalletEventType,
  WalletInitialized,
  type WalletEvents,
} from "../events/WalletEvents";

export class WalletRepository {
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
}
