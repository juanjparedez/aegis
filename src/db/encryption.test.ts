import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomBytes } from "crypto";
import { encrypt, decrypt, getEncryptionKey } from "./encryption.js";
import { AegisErrorCode } from "../core/errors.js";

const TEST_KEY = randomBytes(32);

describe("encryption", () => {
  it("roundtrip encrypt/decrypt", () => {
    const plaintext = "hello world";
    const encrypted = encrypt(plaintext, TEST_KEY);
    const decrypted = decrypt(encrypted, TEST_KEY);
    expect(decrypted).toBe(plaintext);
  });

  it("produces different ciphertext each time (random IV)", () => {
    const plaintext = "same text";
    const a = encrypt(plaintext, TEST_KEY);
    const b = encrypt(plaintext, TEST_KEY);
    expect(a).not.toBe(b);
    // Both decrypt to the same value
    expect(decrypt(a, TEST_KEY)).toBe(plaintext);
    expect(decrypt(b, TEST_KEY)).toBe(plaintext);
  });

  it("wrong key fails decryption", () => {
    const encrypted = encrypt("secret", TEST_KEY);
    const wrongKey = randomBytes(32);
    expect(() => decrypt(encrypted, wrongKey)).toThrow();
  });

  it("tampered ciphertext fails (GCM auth)", () => {
    const encrypted = encrypt("secret", TEST_KEY);
    const buf = Buffer.from(encrypted, "base64");
    // Flip a byte in the ciphertext area
    buf[15] ^= 0xff;
    const tampered = buf.toString("base64");
    expect(() => decrypt(tampered, TEST_KEY)).toThrow();
  });

  it("handles unicode text", () => {
    const plaintext = "buenos días 🌅 こんにちは";
    const encrypted = encrypt(plaintext, TEST_KEY);
    expect(decrypt(encrypted, TEST_KEY)).toBe(plaintext);
  });

  it("handles empty string", () => {
    const encrypted = encrypt("", TEST_KEY);
    expect(decrypt(encrypted, TEST_KEY)).toBe("");
  });

  it("handles large string (10KB)", () => {
    const plaintext = "x".repeat(10240);
    const encrypted = encrypt(plaintext, TEST_KEY);
    expect(decrypt(encrypted, TEST_KEY)).toBe(plaintext);
  });

  describe("getEncryptionKey", () => {
    const savedKey = process.env.AEGIS_ENCRYPTION_KEY;

    afterAll(() => {
      if (savedKey !== undefined) process.env.AEGIS_ENCRYPTION_KEY = savedKey;
      else delete process.env.AEGIS_ENCRYPTION_KEY;
    });

    it("throws EncryptionError when env var missing", () => {
      delete process.env.AEGIS_ENCRYPTION_KEY;
      try {
        getEncryptionKey();
        expect.unreachable("should have thrown");
      } catch (err: any) {
        expect(err.code).toBe(AegisErrorCode.ENCRYPTION_KEY_MISSING);
      }
    });

    it("throws EncryptionError for wrong key length", () => {
      process.env.AEGIS_ENCRYPTION_KEY = "aabbcc"; // 3 bytes, not 32
      try {
        getEncryptionKey();
        expect.unreachable("should have thrown");
      } catch (err: any) {
        expect(err.code).toBe(AegisErrorCode.ENCRYPTION_KEY_MISSING);
        expect(err.message).toContain("32 bytes");
      }
    });

    it("returns Buffer for valid 32-byte hex key", () => {
      const hex = randomBytes(32).toString("hex");
      process.env.AEGIS_ENCRYPTION_KEY = hex;
      const key = getEncryptionKey();
      expect(key).toBeInstanceOf(Buffer);
      expect(key.length).toBe(32);
    });
  });
});
