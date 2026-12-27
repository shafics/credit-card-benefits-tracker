import { schema, type Wallet } from "./engine";
const enc = new TextEncoder();
async function derive(pass: string, salt: Uint8Array<ArrayBuffer>) {
  if (pass.length < 12)
    throw Error("Use a passphrase of at least 12 characters.");
  let material = await crypto.subtle.importKey(
    "raw",
    enc.encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(w: Wallet, pass: string) {
  let salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  let data = enc.encode(JSON.stringify(schema.parse(w)));
  if (data.length > 11999900) throw Error("Backup exceeds 12 MB.");
  let cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await derive(pass, salt),
    data,
  );
  return new Blob(["DF01", salt, iv, cipher]);
}
export async function openVault(file: Blob, pass: string) {
  if (file.size > 12000000 || file.size < 48) throw Error();
  let data = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(data.slice(0, 4)) !== "DF01") throw Error();
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: data.slice(20, 32) },
    await derive(pass, data.slice(4, 20)),
    data.slice(32),
  );
  return schema.parse(JSON.parse(new TextDecoder().decode(plain)));
}
