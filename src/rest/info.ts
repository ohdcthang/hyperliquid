import { ENDPOINTS } from '../constants';
import { Hyperliquid } from '../core';
import { AllMids, CandleSnapshot, L2Book } from '../types';
import { HttpApi, RateLimiter, SymbolConversion } from '../utils';
import { GeneralInfoAPI } from './api';

export class InfoAPI {
  private parent: Hyperliquid;
  private generalAPI: GeneralInfoAPI;
  private httpApi: HttpApi;
  private symbolConversion: SymbolConversion;
  
  constructor(
    baseURL: string,
    rateLimiter: RateLimiter,
    symbolConversion: SymbolConversion,
    parent: Hyperliquid
  ) {
    this.httpApi = new HttpApi(baseURL, ENDPOINTS.INFO, rateLimiter);
    this.symbolConversion = symbolConversion;
    this.parent = parent;

    this.generalAPI = new GeneralInfoAPI(this.httpApi, this.symbolConversion, this.parent);
  }

  async getCandleSnapshot(
    coin: string,
    interval: string,
    startTime: number,
    endTime: number,
    rawResponse: boolean = false
  ): Promise<CandleSnapshot> {
    await this.parent.ensureInitialized();
    return this.generalAPI.getCandleSnapshot(
      coin,
      interval,
      startTime,
      endTime,
      rawResponse
    );
  }

  async getL2Book(
    coin: string,
    rawResponse: boolean = false,
    nSigFigs: number = 5,
    mantissa?: number
  ): Promise<L2Book> {
    await this.parent.ensureInitialized();
    return this.generalAPI.getL2Book(coin, rawResponse, nSigFigs, mantissa);
  }

  async getAllMids(rawResponse: boolean = false): Promise<AllMids> {
    await this.parent.ensureInitialized();
    return this.generalAPI.getAllMids(rawResponse);
  }
}
