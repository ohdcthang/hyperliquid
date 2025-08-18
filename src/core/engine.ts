import { BASE_URLS } from '../constants';
import { InfoAPI } from '../rest';
import { RateLimiter, SymbolConversion } from '../utils';
import { WebSocketClient, WebSocketSubscriptions } from '../websocket';

export interface HyperliquidConfig {
  enableWs?: boolean;
  testnet?: boolean;
  maxReconnectAttempts?: number;
  disableAssetMapRefresh?: boolean;
  assetMapRefreshIntervalMs?: number;
}

export class Hyperliquid {
  static _instance: Hyperliquid | null = null
  private enableWs: boolean;
  private _initialized: boolean = false;
  private _initializing: Promise<void> | null = null;
  private baseUrl: string;
  private rateLimiter: RateLimiter;

  public info: InfoAPI;
  public ws: WebSocketClient;
  public subscriptions: WebSocketSubscriptions;
  public symbolConversion: SymbolConversion;

  constructor(params: HyperliquidConfig = {}) {
    const {
      enableWs = true,
      testnet = false,
      maxReconnectAttempts = 5,
      disableAssetMapRefresh = false,
      assetMapRefreshIntervalMs = 60000,
    } = params;

    this.enableWs = enableWs;

    this.baseUrl = testnet ? BASE_URLS.TESTNET : BASE_URLS.PRODUCTION;
    this.rateLimiter = new RateLimiter();

    this.symbolConversion = new SymbolConversion(
      this.baseUrl,
      this.rateLimiter,
      disableAssetMapRefresh,
      assetMapRefreshIntervalMs
    );

    this.info = new InfoAPI(
      this.baseUrl,
      this.rateLimiter,
      this.symbolConversion,
      this
    );

    if (enableWs) {
      this.ws = new WebSocketClient(testnet, maxReconnectAttempts);

      this.subscriptions = new WebSocketSubscriptions(
        this.ws,
        this.symbolConversion
      );
    } else {
      this.ws = {} as WebSocketClient;
      this.subscriptions = {} as WebSocketSubscriptions;
    }
  }

  static createInstane(params: HyperliquidConfig): Hyperliquid {
    if (Hyperliquid._instance) {
      return Hyperliquid._instance;
    }
    const instance = new Hyperliquid(params);
    Hyperliquid._instance = instance;
    return instance;
  }

  
  public async connect(): Promise<void> {
    if (!this._initialized) {
      if (!this._initializing) {
        this._initializing = this.initialize();
      }
      await this._initializing;
    }
  }

  private async initialize(): Promise<void> {
    if (this._initialized) return;

    try {
      // Note: SymbolConversion will be initialized lazily when first needed
      // This prevents unnecessary API calls for users who don't need symbol conversion

      // Connect WebSocket if enabled
      if (this.enableWs) {
        try {
          await this.ws?.connect();
          //@ts-expect-error
        } catch (wsError: unknown) {
          const errorMessage =
            wsError instanceof Error ? wsError.message : String(wsError);
          console.warn(
            'Failed to establish WebSocket connection:',
            errorMessage
          );
          if (errorMessage.includes('Please install the ws package')) {
            console.warn(
              'To enable WebSocket support, please run: npm install ws'
            );
            this.enableWs = false;
          }
          // Don't throw here - we want to continue initialization even if WebSocket fails
        }
      }

      this._initialized = true;
      this._initializing = null;
    } catch (error) {
      this._initializing = null;
      throw error;
    }
  }

  public async ensureInitialized(): Promise<void> {
    await this.connect();
  }
}
