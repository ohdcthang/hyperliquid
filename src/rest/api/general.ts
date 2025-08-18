import { InfoType } from '../../constants';
import { Hyperliquid } from '../../core';
import { AllMids, CandleSnapshot, L2Book } from '../../types';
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

  async getL2Book(
    coin: string,
    rawResponse: boolean = false,
    nSigFigs: number = 5,
    mantissa?: number
  ): Promise<L2Book> {
    const response = await this.httpApi.makeRequest<L2Book>({
      type: InfoType.L2_BOOK,
      coin: await this.symbolConversion.convertSymbol(coin, 'reverse'),
      nSigFigs,
      mantissa,
    });
    return rawResponse
      ? response
      : await this.symbolConversion.convertResponse(response);
  }

  async getAllMids(rawResponse: boolean = false): Promise<AllMids> {
    const response = await this.httpApi.makeRequest<AllMids>({
      type: InfoType.ALL_MIDS,
    });

    if (rawResponse) {
      if (!response) {
        throw new Error('Failed to fetch AllMids data');
      }
      return response;
    } else {
      const convertedResponse: any = {};
      if (!response) {
        throw new Error('Failed to fetch AllMids data');
      }
      for (const [key, value] of Object.entries(response)) {
        const convertedKey = await this.symbolConversion.convertSymbol(key);
        const convertedValue = parseFloat(value as string);
        convertedResponse[convertedKey] = convertedValue;
      }
      return convertedResponse;
    }
  }
}
