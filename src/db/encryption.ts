import { randomBytes, createCipheriv, createDecipheriv } from "crypto";
import { EncryptionError, AegisErrorCode } from "../core/errors.js";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;

export function getEncryptionKey(): Buffer {
  const hex = process.env.AEGIS_ENCRYPTION_KEY;
  if (!hex) {
    throw new EncryptionError(
      AegisErrorCode.ENCRYPTION_KEY_MISSING,
      "AEGIS_ENCRYPTION_KEY no está definida. Generá una con: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"",
    );
  }
  const buf = Buffer.from(hex, "hex");
  if (buf.length !== KEY_LENGTH) {
    throw new EncryptionError(
      AegisErrorCode.ENCRYPTION_KEY_MISSING,
      `AEGIS_ENCRYPTION_KEY debe ser de ${KEY_LENGTH} bytes (${KEY_LENGTH * 2} caracteres hex). Recibido: ${buf.length} bytes.`,
    );
  }
  return buf;
}

export function encrypt(plaintext: string, key: Buffer): string {
  try {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const authTag = cipher.getAuthTag();
    // Format: IV + ciphertext + authTag, all base64
    return Buffer.concat([iv, encrypted, authTag]).toString("base64");
  } catch (err) {
    throw new EncryptionError(
      AegisErrorCode.ENCRYPTION_FAILED,
      `Encryption failed: ${err instanceof Error ? err.message : "unknown error"}`,
    );
  }
}

export function decrypt(encoded: string, key: Buffer): string {
  try {
    const data = Buffer.from(encoded, "base64");
    const iv = data.subarray(0, IV_LENGTH);
    const authTag = data.subarray(data.length - AUTH_TAG_LENGTH);
    const ciphertext = data.subarray(IV_LENGTH, data.length - AUTH_TAG_LENGTH);

    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    return decipher.update(ciphertext) + decipher.final("utf8");
  } catch (err) {
    if (err instanceof EncryptionError) throw err;
    throw new EncryptionError(
      AegisErrorCode.DECRYPTION_FAILED,
      `Decryption failed: ${err instanceof Error ? err.message : "unknown error"}`,
    );
  }
}
