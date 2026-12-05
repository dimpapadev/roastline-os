import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const KEY_PATH = path.resolve(__dirname, '../../data/.secret.key');

let cachedKey: Buffer | null = null;

function getMasterKey(): Buffer {
  if (cachedKey) return cachedKey;

  if (process.env.ROASTLINE_ENCRYPTION_KEY && process.env.ROASTLINE_ENCRYPTION_KEY.length >= 32) {
    cachedKey = crypto.createHash('sha256').update(process.env.ROASTLINE_ENCRYPTION_KEY).digest();
    return cachedKey;
  }

  fs.mkdirSync(path.dirname(KEY_PATH), { recursive: true });
  if (fs.existsSync(KEY_PATH)) {
    const hex = fs.readFileSync(KEY_PATH, 'utf8').trim();
    if (hex.length === 64) {
      cachedKey = Buffer.from(hex, 'hex');
      return cachedKey;
    }
  }

  const generated = crypto.randomBytes(32);
  fs.writeFileSync(KEY_PATH, generated.toString('hex'), { encoding: 'utf8', mode: 0o600 });
  cachedKey = generated;
  return cachedKey;
}

export function encryptSecrets(secrets: Record<string, string>): string {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(secrets);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptSecrets(blob: string): Record<string, string> {
  if (!blob) return {};
  try {
    const [ivB64, tagB64, dataB64] = blob.split('.');
    if (!ivB64 || !tagB64 || !dataB64) return {};
    const key = getMasterKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return JSON.parse(dec.toString('utf8')) as Record<string, string>;
  } catch {
    return {};
  }
}

export function maskSecret(value: string | undefined | null): string {
  const s = (value ?? '').trim();
  if (!s) return '';
  if (s.length <= 4) return '••••';
  return `••••••••${s.slice(-4)}`;
}
