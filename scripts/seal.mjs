// node scripts/seal.mjs new <private-file> | close | open
import c from "node:crypto";
import fs from "node:fs";
import { execFileSync as run } from "node:child_process";
const PUB = "sealed/key.pub", BOX = "sealed/server.bin", LIST = ["supabase/functions", "supabase/migrations", "notes"];
const mix = (a, b, ctx) => Buffer.from(c.hkdfSync("sha256", Buffer.concat([a, b]), c.createHash("sha256").update(ctx).digest(), "server", 32));
const [cmd, arg] = process.argv.slice(2);
if (cmd === "new") {
  const k = c.generateKeyPairSync("ml-kem-768"), x = c.generateKeyPairSync("x25519"), pem = (o, t) => o.export({ type: t, format: "pem" });
  fs.mkdirSync("sealed", { recursive: true });
  fs.writeFileSync(PUB, pem(k.publicKey, "spki") + pem(x.publicKey, "spki"));
  fs.writeFileSync(arg, pem(k.privateKey, "pkcs8") + pem(x.privateKey, "pkcs8"), { mode: 0o600, flag: "wx" });
} else if (cmd === "close") {
  const [kp, xp] = fs.readFileSync(PUB, "utf8").match(/-----BEGIN[^]+?-----END[^\n]+\n/g).map((p) => c.createPublicKey(p));
  const { sharedKey, ciphertext } = c.encapsulate(kp), e = c.generateKeyPairSync("x25519"), ep = e.publicKey.export({ type: "spki", format: "der" });
  const head = Buffer.concat([ciphertext, ep]), key = mix(sharedKey, c.diffieHellman({ privateKey: e.privateKey, publicKey: xp }), head);
  const iv = c.randomBytes(12), g = c.createCipheriv("aes-256-gcm", key, iv); g.setAAD(head);
  const tar = run("tar", ["-czf", "-", "--sort=name", ...LIST], { maxBuffer: 1 << 28 }), pad = Buffer.alloc(Math.ceil((tar.length + 4) / 65536) * 65536);
  pad.writeUInt32BE(tar.length); tar.copy(pad, 4);
  const len = Buffer.alloc(4); len.writeUInt16BE(ciphertext.length); len.writeUInt16BE(ep.length, 2);
  fs.writeFileSync(BOX, Buffer.concat([len, head, iv, g.update(pad), g.final(), g.getAuthTag()]));
} else if (cmd === "open") {
  const [ks, xs] = process.env.SEAL_KEY.match(/-----BEGIN[^]+?-----END[^\n]+/g).map((p) => c.createPrivateKey(p));
  const b = fs.readFileSync(BOX), n = b.readUInt16BE(0), m = b.readUInt16BE(2), head = b.subarray(4, 4 + n + m), iv = b.subarray(4 + n + m, 16 + n + m);
  const pub = c.createPublicKey({ key: head.subarray(n), type: "spki", format: "der" });
  const key = mix(c.decapsulate(ks, head.subarray(0, n)), c.diffieHellman({ privateKey: xs, publicKey: pub }), head);
  const d = c.createDecipheriv("aes-256-gcm", key, iv); d.setAAD(head); d.setAuthTag(b.subarray(-16));
  const pad = Buffer.concat([d.update(b.subarray(16 + n + m, -16)), d.final()]);
  run("tar", ["-xzf", "-"], { input: pad.subarray(4, 4 + pad.readUInt32BE(0)) });
} else process.exit(2);
