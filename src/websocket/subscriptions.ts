import { AllMids, Candle, WsBook } from '../types';
import { SymbolConversion } from '../utils';
import { WebSocketClient } from './connection';

export class WebSocketSubscriptions {
  private ws: WebSocketClient;
  private symbolConversion: SymbolConversion;
  private activeSubscriptions: Map<string, Set<Function>> = new Map();
  private subscriptionDetails: Map<string, { type: string; params: any }> = new Map();

  constructor(ws: WebSocketClient, symbolConversion: SymbolConversion) {
    this.ws = ws;
    this.symbolConversion = symbolConversion;

    // Listen for reconnect events to resubscribe
    this.ws.on('reconnect', () => {
      this.resubscribeAll();
    });
  }

  private getSubscriptionKey(type: string, params: any = {}): string {
    return `${type}:${JSON.stringify(params)}`;
  }
  
  async subscribeToCandle(
    coin: string,
    interval: string,
    callback: (data: Candle) => void
  ): Promise<void> {
    const convertedCoin = await this.symbolConversion.convertSymbol(
      coin,
      'reverse'
    );
    const subscriptionKey = this.getSubscriptionKey('candle', {
      coin: convertedCoin,
      interval,
    });

    if (this.activeSubscriptions.has(subscriptionKey)) {
      await this.unsubscribeFromCandle(coin, interval);
    }

    this.addSubscriptionCallback(subscriptionKey, callback);

    const messageHandler = async (message: any) => {
      if (
        message.channel === 'candle' &&
        message.data.s === convertedCoin &&
        message.data.i === interval
      ) {
        message = await this.symbolConversion.convertSymbolsInObject(message, [
          's',
        ]);
        callback(message.data);
      }
    };

    (callback as any).__messageHandler = messageHandler;
    this.ws.on('message', messageHandler);
    await this.subscribe({
      type: 'candle',
      coin: convertedCoin,
      interval: interval,
    });
  }

  async subscribeToL2Book(
    coin: string,
    callback: (data: WsBook & { coin: string }) => void
  ): Promise<void> {
    const convertedCoin = await this.symbolConversion.convertSymbol(coin, 'reverse');
    const subscriptionKey = this.getSubscriptionKey('l2Book', { coin: convertedCoin });

    if (this.activeSubscriptions.has(subscriptionKey)) {
      await this.unsubscribeFromL2Book(coin);
    }

    this.addSubscriptionCallback(subscriptionKey, callback);

    const messageHandler = async (message: any) => {
      if (message.channel === 'l2Book' && message.data.coin === convertedCoin) {
        message = await this.symbolConversion.convertSymbolsInObject(message, ['coin']);
        callback(message.data);
      }
    };

    (callback as any).__messageHandler = messageHandler;
    this.ws.on('message', messageHandler);
    await this.subscribe({ type: 'l2Book', coin: convertedCoin });
  }

  async subscribeToAllMids(callback: (data: AllMids) => void): Promise<void> {
    if (typeof callback !== 'function') {
      throw new Error('Callback must be a function');
    }

    const subscriptionKey = this.getSubscriptionKey('allMids');

    // Remove existing subscription if any
    if (this.activeSubscriptions.has(subscriptionKey)) {
      await this.unsubscribeFromAllMids();
    }

    this.addSubscriptionCallback(subscriptionKey, callback);

    const messageHandler = async (message: any) => {
      if (message.channel === 'allMids') {
        if (message.data.mids) {
          const convertedData: AllMids = {};
          for (const [key, value] of Object.entries(message.data.mids)) {
            const convertedKey = await this.symbolConversion.convertSymbol(key);
            const convertedValue = this.symbolConversion.convertToNumber(value);
            convertedData[convertedKey] = convertedValue;
          }
          callback(convertedData);
        }
      }
    };

    (callback as any).__messageHandler = messageHandler;
    this.ws.on('message', messageHandler);
    await this.subscribe({ type: 'allMids' });
  }

  async subscribeToTrades(coin: string, callback: (data: any) => void): Promise<void> {
    const convertedCoin = await this.symbolConversion.convertSymbol(coin, 'reverse');
    const subscriptionKey = this.getSubscriptionKey('trades', { coin: convertedCoin });

    if (this.activeSubscriptions.has(subscriptionKey)) {
      await this.unsubscribeFromTrades(coin);
    }

    this.addSubscriptionCallback(subscriptionKey, callback);

    const messageHandler = async (message: any) => {
      if (message.channel === 'trades' && message.data[0].coin === convertedCoin) {
        message = await this.symbolConversion.convertSymbolsInObject(message, ['coin']);
        callback(message.data);
      }
    };

    (callback as any).__messageHandler = messageHandler;
    this.ws.on('message', messageHandler);
    await this.subscribe({ type: 'trades', coin: convertedCoin });
  }


  private async subscribe(subscription: { type: string; [key: string]: any }): Promise<void> {
    // Check if we can add another subscription
    if (!this.ws.incrementSubscriptionCount()) {
      throw new Error('Maximum subscription limit reached (1000 subscriptions per IP)');
    }

    try {
      await this.ws.sendMessage({ method: 'subscribe', subscription: subscription });

      // Store subscription details for resubscription
      const subscriptionKey = this.getSubscriptionKey(subscription.type, subscription);
      this.subscriptionDetails.set(subscriptionKey, {
        type: subscription.type,
        params: subscription,
      });
    } catch (error) {
      // If subscription fails, decrement the count
      this.ws.decrementSubscriptionCount();
      throw error;
    }
  }

  async unsubscribeFromL2Book(coin: string): Promise<void> {
    const convertedCoin = await this.symbolConversion.convertSymbol(coin, 'reverse');
    const subscriptionKey = this.getSubscriptionKey('l2Book', { coin: convertedCoin });
    const callbacks = this.activeSubscriptions.get(subscriptionKey);

    if (callbacks) {
      for (const callback of callbacks) {
        const messageHandler = (callback as any).__messageHandler;
        if (messageHandler) {
          this.ws.removeListener('message', messageHandler);
          delete (callback as any).__messageHandler;
        }
      }
      this.activeSubscriptions.delete(subscriptionKey);
    }

    await this.unsubscribe({ type: 'l2Book', coin: convertedCoin });
  }

  private async unsubscribe(subscription: { type: string; [key: string]: any }): Promise<void> {
    const convertedSubscription = await this.symbolConversion.convertSymbolsInObject(subscription);
    await this.ws.sendMessage({ method: 'unsubscribe', subscription: convertedSubscription });
    // Decrement subscription count when unsubscribing
    this.ws.decrementSubscriptionCount();

    // Remove subscription details
    const subscriptionKey = this.getSubscriptionKey(subscription.type, subscription);
    this.subscriptionDetails.delete(subscriptionKey);
  }


  async unsubscribeFromCandle(coin: string, interval: string): Promise<void> {
    const convertedCoin = await this.symbolConversion.convertSymbol(coin, 'reverse');
    const subscriptionKey = this.getSubscriptionKey('candle', { coin: convertedCoin, interval });
    const callbacks = this.activeSubscriptions.get(subscriptionKey);

    if (callbacks) {
      for (const callback of callbacks) {
        const messageHandler = (callback as any).__messageHandler;
        if (messageHandler) {
          this.ws.removeListener('message', messageHandler);
          delete (callback as any).__messageHandler;
        }
      }
      this.activeSubscriptions.delete(subscriptionKey);
    }

    await this.unsubscribe({ type: 'candle', coin: convertedCoin, interval: interval });
  }

  private addSubscriptionCallback(key: string, callback: Function): void {
    if (!this.activeSubscriptions.has(key)) {
      this.activeSubscriptions.set(key, new Set());
    }
    this.activeSubscriptions.get(key)?.add(callback);
  }

  async resubscribeAll(): Promise<void> {
    const subscriptionsToRestore = new Map(this.subscriptionDetails);

    this.subscriptionDetails.clear();

    for (const [, details] of subscriptionsToRestore.entries()) {
      try {
        console.log(`Resubscribing to ${details.type}`);
        await this.subscribe(details.params);
      } catch (error) {
        console.error(`Failed to resubscribe to ${details.type}:`, error);
      }
    }

    console.log('Resubscription complete');
  }

  async unsubscribeFromAllMids(): Promise<void> {
    const subscriptionKey = this.getSubscriptionKey('allMids');
    const callbacks = this.activeSubscriptions.get(subscriptionKey);

    if (callbacks) {
      for (const callback of callbacks) {
        const messageHandler = (callback as any).__messageHandler;
        if (messageHandler) {
          this.ws.removeListener('message', messageHandler);
          delete (callback as any).__messageHandler;
        }
      }
      this.activeSubscriptions.delete(subscriptionKey);
    }

    await this.unsubscribe({ type: 'allMids' });
  }


  async unsubscribeFromTrades(coin: string): Promise<void> {
    const convertedCoin = await this.symbolConversion.convertSymbol(coin, 'reverse');
    const subscriptionKey = this.getSubscriptionKey('trades', { coin: convertedCoin });
    const callbacks = this.activeSubscriptions.get(subscriptionKey);

    if (callbacks) {
      for (const callback of callbacks) {
        const messageHandler = (callback as any).__messageHandler;
        if (messageHandler) {
          this.ws.removeListener('message', messageHandler);
          delete (callback as any).__messageHandler;
        }
      }
      this.activeSubscriptions.delete(subscriptionKey);
    }

    await this.unsubscribe({ type: 'trades', coin: convertedCoin });
  }
}
