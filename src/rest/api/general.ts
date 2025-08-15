import { InfoType } from '../../constants';
import { Hyperliquid } from '../../core';
import { CandleSnapshot } from '../../types';
import { HttpApi, SymbolConversion } from '../../utils';

export class GeneralInfoAPI {
  //@ts-expect-error
  private parent: Hyperliquid;

  constructor(
    private httpApi: HttpApi,
    private symbolConversion: SymbolConversion,
    parent: Hyperliquid
  ) {
    this.parent = parent;
  }

  async getCandleSnapshot(
    coin: string,
    interval: string,
    startTime: number,
    endTime: number,
    rawResponse: boolean = false
  ): Promise<CandleSnapshot> {
    const response = await this.httpApi.makeRequest<CandleSnapshot>({
      type: InfoType.CANDLE_SNAPSHOT,
      req: {
        coin: await this.symbolConversion.convertSymbol(coin, 'reverse'),
        interval: interval,
        startTime: startTime,
        endTime: endTime,
      },
    });

    return rawResponse
      ? response
      : await this.symbolConversion.convertResponse(response, ['s']);
  }
}
