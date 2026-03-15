export const WalletEventType = {
  WalletInitialized: "WalletInitialized",
  MoneyDeposited: "MoneyDeposited",
  MoneyWithdrawn: "MoneyWithdrawn",
} as const;

export class WalletInitialized {
  public get timestamp(): Date {
    return this._timestamp;
  }
  public set timestamp(value: Date) {
    this._timestamp = value;
  }
  public get balance(): number {
    return this._balance;
  }
  public set balance(value: number) {
    this._balance = value;
  }
  public get aggregateId(): string {
    return this._aggregateId;
  }
  public set aggregateId(value: string) {
    this._aggregateId = value;
  }
  public get version(): number {
    return this._version;
  }
  public set version(value: number) {
    this._version = value;
  }
  constructor(
    readonly type = WalletEventType.WalletInitialized,
    private _aggregateId: string,
    private _version: number = 0,
    private _balance: number = 0,
    private _timestamp: Date,
  ) {}
}

export class MoneyDeposited {
  public get timestamp(): Date {
    return this._timestamp;
  }
  public set timestamp(value: Date) {
    this._timestamp = value;
  }
  public get amount(): number {
    return this._amount;
  }
  public set amount(value: number) {
    this._amount = value;
  }
  public get version(): number {
    return this._version;
  }
  public set version(value: number) {
    this._version = value;
  }
  public get aggregateId(): string {
    return this._aggregateId;
  }
  public set aggregateId(value: string) {
    this._aggregateId = value;
  }
  constructor(
    readonly type = WalletEventType.MoneyDeposited,
    private _aggregateId: string,
    private _version: number,
    private _amount: number,
    private _timestamp: Date,
  ) {}
}

export class MoneyWithdrawn {
  public get timestamp(): Date {
    return this._timestamp;
  }
  public set timestamp(value: Date) {
    this._timestamp = value;
  }
  public get withdraw(): number {
    return this._withdraw;
  }
  public set withdraw(value: number) {
    this._withdraw = value;
  }
  public get version(): number {
    return this._version;
  }
  public set version(value: number) {
    this._version = value;
  }
  public get aggregateId(): string {
    return this._aggregateId;
  }
  public set aggregateId(value: string) {
    this._aggregateId = value;
  }
  public get type() {
    return this._type;
  }
  constructor(
    private readonly _type = WalletEventType.MoneyWithdrawn,
    private _aggregateId: string,
    private _version: number,
    private _withdraw: number,
    private _timestamp: Date,
  ) {}
}
export type WalletEvents = WalletInitialized | MoneyWithdrawn | MoneyDeposited;
