import { getDb, toPlain } from '../db/connection.js';
import { decryptSecrets, encryptSecrets, maskSecret } from './cryptoVault.js';
import { getStoreSettings } from './adminService.js';
import type {
  EftPosProviderType,
  IntegrationMode,
  IntegrationsPublicState,
  IrisIntegrationPublicConfig,
  IrisProviderType,
  MyDataIntegrationPublicConfig,
  MyDataProviderType,
  VivaIntegrationPublicConfig,
  WalletIntegrationPublicConfig,
  WalletProviderType,
} from '@roastline/shared';

export interface VivaInternalConfig {
  enabled: boolean;
  mode: IntegrationMode;
  provider: EftPosProviderType;
  merchantId: string;
  clientId: string;
  clientSecret: string;
  terminalId: string;
  cashRegisterId: string;
  sourceCode: string;
  apiBaseUrl: string;
  aadeInterconnectionEnabled: boolean;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface WalletInternalConfig {
  enabled: boolean;
  mode: IntegrationMode;
  provider: WalletProviderType;
  applePayEnabled: boolean;
  googlePayEnabled: boolean;
  appleMerchantId: string;
  googleMerchantId: string;
  gatewayApiUrl: string;
  gatewayApiKey: string;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface IrisInternalConfig {
  enabled: boolean;
  mode: IntegrationMode;
  provider: IrisProviderType;
  merchantId: string;
  merchantAfm: string;
  iban: string;
  apiBaseUrl: string;
  apiKey: string;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

export interface MyDataInternalConfig {
  enabled: boolean;
  mode: IntegrationMode;
  provider: MyDataProviderType;
  aadeUserId: string;
  subscriptionKey: string;
  ypahesApiUrl: string;
  ypahesApiKey: string;
  branchCode: number;
  receiptSeries: string;
  invoiceSeries: string;
  autoTransmitOnPay: boolean;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string | null;
}

function readModuleRow(moduleId: 'viva' | 'iris' | 'wallets' | 'mydata'): {
  config: Record<string, unknown>;
  secrets: Record<string, string>;
} {
  const db = getDb();
  const row = db
    .prepare('SELECT config_json, encrypted_secrets_json FROM integration_configs WHERE module_id = ?')
    .get(moduleId);
  if (!row) return { config: {}, secrets: {} };
  const plain = toPlain<{ config_json: string; encrypted_secrets_json: string }>(row);
  let config: Record<string, unknown> = {};
  try {
    config = JSON.parse(plain.config_json || '{}') as Record<string, unknown>;
  } catch {
    config = {};
  }
  const secrets = decryptSecrets(plain.encrypted_secrets_json || '');
  return { config, secrets };
}

function writeModuleRow(
  moduleId: 'viva' | 'iris' | 'wallets' | 'mydata',
  config: Record<string, unknown>,
  secrets: Record<string, string>
): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO integration_configs (module_id, config_json, encrypted_secrets_json, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(module_id) DO UPDATE SET
      config_json = excluded.config_json,
      encrypted_secrets_json = excluded.encrypted_secrets_json,
      updated_at = excluded.updated_at
  `).run(moduleId, JSON.stringify(config), encryptSecrets(secrets), now);
}

export function getVivaConfigInternal(): VivaInternalConfig {
  const { config, secrets } = readModuleRow('viva');
  return {
    enabled: config.enabled !== undefined ? Boolean(config.enabled) : true,
    mode: ((process.env.VIVA_MODE as IntegrationMode) || (config.mode as IntegrationMode) || 'demo'),
    provider: (config.provider as EftPosProviderType) || 'viva_cloud_terminal',
    merchantId: String(process.env.VIVA_MERCHANT_ID || config.merchantId || ''),
    clientId: String(process.env.VIVA_CLIENT_ID || config.clientId || ''),
    clientSecret: String(process.env.VIVA_CLIENT_SECRET || secrets.clientSecret || ''),
    terminalId: String(process.env.VIVA_TERMINAL_ID || config.terminalId || 'VIVA-TID-4092'),
    cashRegisterId: String(process.env.VIVA_CASH_REGISTER_ID || config.cashRegisterId || 'ECR-ROASTLINE-01'),
    sourceCode: String(process.env.VIVA_SOURCE_CODE || config.sourceCode || 'Default'),
    apiBaseUrl: String(process.env.EFTPOS_API_BASE_URL || config.apiBaseUrl || ''),
    aadeInterconnectionEnabled: config.aadeInterconnectionEnabled !== undefined ? Boolean(config.aadeInterconnectionEnabled) : true,
    lastTestedAt: (config.lastTestedAt as string) ?? null,
    lastTestStatus: (config.lastTestStatus as 'ok' | 'error' | null) ?? null,
    lastTestMessage: (config.lastTestMessage as string) ?? null,
  };
}

export function getIrisConfigInternal(): IrisInternalConfig {
  const { config, secrets } = readModuleRow('iris');
  const settings = getStoreSettings();
  return {
    enabled: config.enabled !== undefined ? Boolean(config.enabled) : true,
    mode: ((process.env.IRIS_MODE as IntegrationMode) || (config.mode as IntegrationMode) || 'demo'),
    provider: (config.provider as IrisProviderType) || 'viva_iris',
    merchantId: String(process.env.IRIS_MERCHANT_ID || config.merchantId || settings.irisMerchantId || 'GR-IRIS-801234567'),
    merchantAfm: String(config.merchantAfm || settings.afm || '801234567'),
    iban: String(config.iban || ''),
    apiBaseUrl: String(process.env.IRIS_API_BASE_URL || config.apiBaseUrl || ''),
    apiKey: String(process.env.IRIS_API_KEY || secrets.apiKey || ''),
    lastTestedAt: (config.lastTestedAt as string) ?? null,
    lastTestStatus: (config.lastTestStatus as 'ok' | 'error' | null) ?? null,
    lastTestMessage: (config.lastTestMessage as string) ?? null,
  };
}

export function getWalletConfigInternal(): WalletInternalConfig {
  const { config, secrets } = readModuleRow('wallets');
  return {
    enabled: config.enabled !== undefined ? Boolean(config.enabled) : true,
    mode: ((process.env.WALLET_MODE as IntegrationMode) || (config.mode as IntegrationMode) || 'demo'),
    provider: (config.provider as WalletProviderType) || 'viva_nfc',
    applePayEnabled: config.applePayEnabled !== undefined ? Boolean(config.applePayEnabled) : true,
    googlePayEnabled: config.googlePayEnabled !== undefined ? Boolean(config.googlePayEnabled) : true,
    appleMerchantId: String(process.env.APPLE_MERCHANT_ID || config.appleMerchantId || ''),
    googleMerchantId: String(process.env.GOOGLE_MERCHANT_ID || config.googleMerchantId || ''),
    gatewayApiUrl: String(process.env.WALLET_GATEWAY_URL || config.gatewayApiUrl || ''),
    gatewayApiKey: String(process.env.WALLET_GATEWAY_KEY || secrets.gatewayApiKey || ''),
    lastTestedAt: (config.lastTestedAt as string) ?? null,
    lastTestStatus: (config.lastTestStatus as 'ok' | 'error' | null) ?? null,
    lastTestMessage: (config.lastTestMessage as string) ?? null,
  };
}

export function getMyDataConfigInternal(): MyDataInternalConfig {
  const { config, secrets } = readModuleRow('mydata');
  return {
    enabled: config.enabled !== undefined ? Boolean(config.enabled) : true,
    mode: ((process.env.MYDATA_MODE as IntegrationMode) || (config.mode as IntegrationMode) || 'demo'),
    provider: (config.provider as MyDataProviderType) || 'aade_mydata_direct',
    aadeUserId: String(process.env.MYDATA_USER_ID || config.aadeUserId || ''),
    subscriptionKey: String(process.env.MYDATA_SUBSCRIPTION_KEY || secrets.subscriptionKey || ''),
    ypahesApiUrl: String(process.env.YPAHES_API_URL || config.ypahesApiUrl || ''),
    ypahesApiKey: String(process.env.YPAHES_API_KEY || secrets.ypahesApiKey || ''),
    branchCode: Number(config.branchCode) || 0,
    receiptSeries: String(config.receiptSeries || 'Α'),
    invoiceSeries: String(config.invoiceSeries || 'Τ'),
    autoTransmitOnPay: config.autoTransmitOnPay !== undefined ? Boolean(config.autoTransmitOnPay) : true,
    lastTestedAt: (config.lastTestedAt as string) ?? null,
    lastTestStatus: (config.lastTestStatus as 'ok' | 'error' | null) ?? null,
    lastTestMessage: (config.lastTestMessage as string) ?? null,
  };
}

export function getPublicIntegrations(): IntegrationsPublicState {
  const v = getVivaConfigInternal();
  const i = getIrisConfigInternal();
  const w = getWalletConfigInternal();
  const m = getMyDataConfigInternal();

  const viva: VivaIntegrationPublicConfig = {
    enabled: v.enabled,
    mode: v.mode,
    provider: v.provider,
    merchantId: v.merchantId,
    clientId: v.clientId,
    hasClientSecret: Boolean(v.clientSecret),
    clientSecretPreview: maskSecret(v.clientSecret),
    terminalId: v.terminalId,
    cashRegisterId: v.cashRegisterId,
    sourceCode: v.sourceCode,
    apiBaseUrl: v.apiBaseUrl,
    aadeInterconnectionEnabled: v.aadeInterconnectionEnabled,
    lastTestedAt: v.lastTestedAt,
    lastTestStatus: v.lastTestStatus,
    lastTestMessage: v.lastTestMessage,
  };

  const wallets: WalletIntegrationPublicConfig = {
    enabled: w.enabled,
    mode: w.mode,
    provider: w.provider,
    applePayEnabled: w.applePayEnabled,
    googlePayEnabled: w.googlePayEnabled,
    appleMerchantId: w.appleMerchantId,
    googleMerchantId: w.googleMerchantId,
    gatewayApiUrl: w.gatewayApiUrl,
    hasGatewayApiKey: Boolean(w.gatewayApiKey),
    gatewayApiKeyPreview: maskSecret(w.gatewayApiKey),
    lastTestedAt: w.lastTestedAt,
    lastTestStatus: w.lastTestStatus,
    lastTestMessage: w.lastTestMessage,
  };

  const iris: IrisIntegrationPublicConfig = {
    enabled: i.enabled,
    mode: i.mode,
    provider: i.provider,
    merchantId: i.merchantId,
    merchantAfm: i.merchantAfm,
    iban: i.iban,
    apiBaseUrl: i.apiBaseUrl,
    hasApiKey: Boolean(i.apiKey),
    apiKeyPreview: maskSecret(i.apiKey),
    lastTestedAt: i.lastTestedAt,
    lastTestStatus: i.lastTestStatus,
    lastTestMessage: i.lastTestMessage,
  };

  const mydata: MyDataIntegrationPublicConfig = {
    enabled: m.enabled,
    mode: m.mode,
    provider: m.provider,
    aadeUserId: m.aadeUserId,
    hasSubscriptionKey: Boolean(m.subscriptionKey),
    subscriptionKeyPreview: maskSecret(m.subscriptionKey),
    ypahesApiUrl: m.ypahesApiUrl,
    hasYpahesApiKey: Boolean(m.ypahesApiKey),
    ypahesApiKeyPreview: maskSecret(m.ypahesApiKey),
    branchCode: m.branchCode,
    receiptSeries: m.receiptSeries,
    invoiceSeries: m.invoiceSeries,
    autoTransmitOnPay: m.autoTransmitOnPay,
    lastTestedAt: m.lastTestedAt,
    lastTestStatus: m.lastTestStatus,
    lastTestMessage: m.lastTestMessage,
  };

  return { viva, iris, wallets, mydata };
}

export function updateVivaConfig(patch: Partial<VivaInternalConfig> & { clearClientSecret?: boolean }): VivaIntegrationPublicConfig {
  const cur = getVivaConfigInternal();
  const nextSecret = patch.clearClientSecret
    ? ''
    : patch.clientSecret && patch.clientSecret.trim() !== ''
    ? patch.clientSecret.trim()
    : cur.clientSecret;

  const nextConfig = {
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
    mode: patch.mode ?? cur.mode,
    provider: patch.provider ?? cur.provider,
    merchantId: patch.merchantId !== undefined ? patch.merchantId.trim() : cur.merchantId,
    clientId: patch.clientId !== undefined ? patch.clientId.trim() : cur.clientId,
    terminalId: patch.terminalId !== undefined ? patch.terminalId.trim() : cur.terminalId,
    cashRegisterId: patch.cashRegisterId !== undefined ? patch.cashRegisterId.trim() : cur.cashRegisterId,
    sourceCode: patch.sourceCode !== undefined ? patch.sourceCode.trim() : cur.sourceCode,
    apiBaseUrl: patch.apiBaseUrl !== undefined ? patch.apiBaseUrl.trim() : cur.apiBaseUrl,
    aadeInterconnectionEnabled:
      patch.aadeInterconnectionEnabled !== undefined ? Boolean(patch.aadeInterconnectionEnabled) : cur.aadeInterconnectionEnabled,
    lastTestedAt: patch.lastTestedAt !== undefined ? patch.lastTestedAt : cur.lastTestedAt,
    lastTestStatus: patch.lastTestStatus !== undefined ? patch.lastTestStatus : cur.lastTestStatus,
    lastTestMessage: patch.lastTestMessage !== undefined ? patch.lastTestMessage : cur.lastTestMessage,
  };

  writeModuleRow('viva', nextConfig, { clientSecret: nextSecret });
  return getPublicIntegrations().viva;
}

export function updateIrisConfig(patch: Partial<IrisInternalConfig> & { clearApiKey?: boolean }): IrisIntegrationPublicConfig {
  const cur = getIrisConfigInternal();
  const nextKey = patch.clearApiKey
    ? ''
    : patch.apiKey && patch.apiKey.trim() !== ''
    ? patch.apiKey.trim()
    : cur.apiKey;

  const nextConfig = {
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
    mode: patch.mode ?? cur.mode,
    provider: patch.provider ?? cur.provider,
    merchantId: patch.merchantId !== undefined ? patch.merchantId.trim() : cur.merchantId,
    merchantAfm: patch.merchantAfm !== undefined ? patch.merchantAfm.trim() : cur.merchantAfm,
    iban: patch.iban !== undefined ? patch.iban.trim() : cur.iban,
    apiBaseUrl: patch.apiBaseUrl !== undefined ? patch.apiBaseUrl.trim() : cur.apiBaseUrl,
    lastTestedAt: patch.lastTestedAt !== undefined ? patch.lastTestedAt : cur.lastTestedAt,
    lastTestStatus: patch.lastTestStatus !== undefined ? patch.lastTestStatus : cur.lastTestStatus,
    lastTestMessage: patch.lastTestMessage !== undefined ? patch.lastTestMessage : cur.lastTestMessage,
  };

  writeModuleRow('iris', nextConfig, { apiKey: nextKey });
  return getPublicIntegrations().iris;
}

export function updateWalletConfig(
  patch: Partial<WalletInternalConfig> & { clearGatewayApiKey?: boolean }
): WalletIntegrationPublicConfig {
  const cur = getWalletConfigInternal();
  const nextKey = patch.clearGatewayApiKey
    ? ''
    : patch.gatewayApiKey && patch.gatewayApiKey.trim() !== ''
    ? patch.gatewayApiKey.trim()
    : cur.gatewayApiKey;

  const nextConfig = {
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
    mode: patch.mode ?? cur.mode,
    provider: patch.provider ?? cur.provider,
    applePayEnabled: patch.applePayEnabled !== undefined ? Boolean(patch.applePayEnabled) : cur.applePayEnabled,
    googlePayEnabled: patch.googlePayEnabled !== undefined ? Boolean(patch.googlePayEnabled) : cur.googlePayEnabled,
    appleMerchantId: patch.appleMerchantId !== undefined ? patch.appleMerchantId.trim() : cur.appleMerchantId,
    googleMerchantId: patch.googleMerchantId !== undefined ? patch.googleMerchantId.trim() : cur.googleMerchantId,
    gatewayApiUrl: patch.gatewayApiUrl !== undefined ? patch.gatewayApiUrl.trim() : cur.gatewayApiUrl,
    lastTestedAt: patch.lastTestedAt !== undefined ? patch.lastTestedAt : cur.lastTestedAt,
    lastTestStatus: patch.lastTestStatus !== undefined ? patch.lastTestStatus : cur.lastTestStatus,
    lastTestMessage: patch.lastTestMessage !== undefined ? patch.lastTestMessage : cur.lastTestMessage,
  };

  writeModuleRow('wallets', nextConfig, { gatewayApiKey: nextKey });
  return getPublicIntegrations().wallets;
}

export function updateMyDataConfig(
  patch: Partial<MyDataInternalConfig> & { clearSubscriptionKey?: boolean; clearYpahesApiKey?: boolean }
): MyDataIntegrationPublicConfig {
  const cur = getMyDataConfigInternal();
  const nextSubKey = patch.clearSubscriptionKey
    ? ''
    : patch.subscriptionKey && patch.subscriptionKey.trim() !== ''
    ? patch.subscriptionKey.trim()
    : cur.subscriptionKey;
  const nextYpahesKey = patch.clearYpahesApiKey
    ? ''
    : patch.ypahesApiKey && patch.ypahesApiKey.trim() !== ''
    ? patch.ypahesApiKey.trim()
    : cur.ypahesApiKey;

  const nextConfig = {
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
    mode: patch.mode ?? cur.mode,
    provider: patch.provider ?? cur.provider,
    aadeUserId: patch.aadeUserId !== undefined ? patch.aadeUserId.trim() : cur.aadeUserId,
    ypahesApiUrl: patch.ypahesApiUrl !== undefined ? patch.ypahesApiUrl.trim() : cur.ypahesApiUrl,
    branchCode: patch.branchCode !== undefined ? Math.max(0, Number(patch.branchCode) || 0) : cur.branchCode,
    receiptSeries: patch.receiptSeries !== undefined ? patch.receiptSeries.trim() || 'Α' : cur.receiptSeries,
    invoiceSeries: patch.invoiceSeries !== undefined ? patch.invoiceSeries.trim() || 'Τ' : cur.invoiceSeries,
    autoTransmitOnPay: patch.autoTransmitOnPay !== undefined ? Boolean(patch.autoTransmitOnPay) : cur.autoTransmitOnPay,
    lastTestedAt: patch.lastTestedAt !== undefined ? patch.lastTestedAt : cur.lastTestedAt,
    lastTestStatus: patch.lastTestStatus !== undefined ? patch.lastTestStatus : cur.lastTestStatus,
    lastTestMessage: patch.lastTestMessage !== undefined ? patch.lastTestMessage : cur.lastTestMessage,
  };

  writeModuleRow('mydata', nextConfig, {
    subscriptionKey: nextSubKey,
    ypahesApiKey: nextYpahesKey,
  });
  return getPublicIntegrations().mydata;
}
