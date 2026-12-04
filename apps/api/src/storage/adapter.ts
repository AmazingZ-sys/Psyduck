import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { hmacSha256Hex, safeEqualString } from "../lib/http.js";

export type PresignedPutResult = {
  uploadUrl: string;
  headers: Record<string, string>;
  expiresAt: Date;
};

export type LocalUploadTokenPayload = {
  stagingKey: string;
  mimeType: string;
  maxBytes: number;
  exp: number;
};

export type StorageAdapter = {
  driver: "local" | "s3";
  createPresignedPut: (params: {
    stagingKey: string;
    mimeType: string;
    maxBytes: number;
    expiresInSeconds: number;
  }) => Promise<PresignedPutResult>;
  putObject: (key: string, data: Buffer, mimeType: string) => Promise<void>;
  getObject: (key: string) => Promise<Buffer | null>;
  deleteObject: (key: string) => Promise<void>;
  verifyLocalUploadToken?: (token: string) => LocalUploadTokenPayload | null;
};

const SAFE_STORAGE_KEY = /^[a-z0-9][a-z0-9/_-]{1,200}(?:\.[a-z0-9]{1,10})?$/;

function assertSafeStorageKey(key: string): void {
  if (!SAFE_STORAGE_KEY.test(key) || key.includes("..")) {
    throw new Error("Invalid storage object key");
  }
}

export class LocalFileStorageAdapter implements StorageAdapter {
  readonly driver = "local" as const;
  private readonly baseDir: string;
  private readonly signingSecret: string;

  constructor(options: { baseDir: string; signingSecret: string }) {
    this.baseDir = resolve(options.baseDir);
    this.signingSecret = options.signingSecret;
  }

  private resolveKeyPath(key: string): string {
    assertSafeStorageKey(key);
    const fullPath = resolve(this.baseDir, key);
    const rel = relative(this.baseDir, fullPath);
    if (rel.startsWith("..") || rel === "") {
      throw new Error("Storage path escaped base directory");
    }
    return fullPath;
  }

  async createPresignedPut(params: {
    stagingKey: string;
    mimeType: string;
    maxBytes: number;
    expiresInSeconds: number;
  }): Promise<PresignedPutResult> {
    assertSafeStorageKey(params.stagingKey);
    const expiresAt = new Date(Date.now() + params.expiresInSeconds * 1_000);
    const payload: LocalUploadTokenPayload = {
      stagingKey: params.stagingKey,
      mimeType: params.mimeType,
      maxBytes: params.maxBytes,
      exp: expiresAt.getTime(),
    };
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = hmacSha256Hex(this.signingSecret, encoded);
    const token = `${encoded}.${sig}`;

    return {
      uploadUrl: `/api/v1/admin/media/uploads/${token}`,
      headers: {
        "Content-Type": params.mimeType,
      },
      expiresAt,
    };
  }

  verifyLocalUploadToken(token: string): LocalUploadTokenPayload | null {
    const dotIndex = token.indexOf(".");
    if (dotIndex <= 0 || dotIndex !== token.lastIndexOf(".")) {
      return null;
    }
    const encoded = token.slice(0, dotIndex);
    const providedSig = token.slice(dotIndex + 1);
    const expectedSig = hmacSha256Hex(this.signingSecret, encoded);
    if (!safeEqualString(providedSig, expectedSig)) {
      return null;
    }
    try {
      const parsed = JSON.parse(
        Buffer.from(encoded, "base64url").toString("utf8"),
      ) as Partial<LocalUploadTokenPayload>;
      if (
        typeof parsed.stagingKey !== "string" ||
        typeof parsed.mimeType !== "string" ||
        typeof parsed.maxBytes !== "number" ||
        typeof parsed.exp !== "number"
      ) {
        return null;
      }
      if (Date.now() > parsed.exp) {
        return null;
      }
      assertSafeStorageKey(parsed.stagingKey);
      return {
        stagingKey: parsed.stagingKey,
        mimeType: parsed.mimeType,
        maxBytes: parsed.maxBytes,
        exp: parsed.exp,
      };
    } catch {
      return null;
    }
  }

  async putObject(key: string, data: Buffer): Promise<void> {
    const filePath = this.resolveKeyPath(key);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, data);
  }

  async getObject(key: string): Promise<Buffer | null> {
    const filePath = this.resolveKeyPath(key);
    try {
      return await readFile(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return null;
      }
      throw error;
    }
  }

  async deleteObject(key: string): Promise<void> {
    const filePath = this.resolveKeyPath(key);
    await rm(filePath, { force: true });
  }
}

export class S3StorageAdapter implements StorageAdapter {
  readonly driver = "s3" as const;
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(options: {
    endpoint: string;
    region?: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;
  }) {
    this.bucket = options.bucket;
    this.client = new S3Client({
      endpoint: options.endpoint,
      region: options.region ?? "auto",
      credentials: {
        accessKeyId: options.accessKeyId,
        secretAccessKey: options.secretAccessKey,
      },
      forcePathStyle: true,
    });
  }

  async createPresignedPut(params: {
    stagingKey: string;
    mimeType: string;
    maxBytes: number;
    expiresInSeconds: number;
  }): Promise<PresignedPutResult> {
    assertSafeStorageKey(params.stagingKey);
    const expiresAt = new Date(Date.now() + params.expiresInSeconds * 1_000);
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: params.stagingKey,
      ContentType: params.mimeType,
    });
    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: params.expiresInSeconds,
    });
    return {
      uploadUrl,
      headers: {
        "Content-Type": params.mimeType,
      },
      expiresAt,
    };
  }

  async putObject(key: string, data: Buffer, mimeType: string): Promise<void> {
    assertSafeStorageKey(key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ContentType: mimeType,
      }),
    );
  }

  async getObject(key: string): Promise<Buffer | null> {
    assertSafeStorageKey(key);
    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      if (!response.Body) {
        return null;
      }
      const bytes = await response.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (error) {
      const name = (error as { name?: string })?.name;
      if (name === "NoSuchKey" || name === "NotFound") {
        return null;
      }
      throw error;
    }
  }

  async deleteObject(key: string): Promise<void> {
    assertSafeStorageKey(key);
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }
}
