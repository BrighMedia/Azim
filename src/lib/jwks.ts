// The PUBLIC key Supabase signs logins with (anyone can read it at /auth/v1/.well-known/jwks.json). Having it here means a
// fresh server checks a login without first downloading the key. If Supabase ever rotates the key, the check falls back
// to downloading the new one by itself, so nothing breaks.
export const PUBLIC_JWKS = {
  keys: [
    { alg: "ES256", crv: "P-256", ext: true, key_ops: ["verify"], kid: "ac6042b9-49b0-46e7-b6d8-a880ff83baa6", kty: "EC", use: "sig", x: "faWkB8s7AGuL95_rfHaL9HHHMajQwzFXrM8r9kl36g4", y: "1244t2grUwyQ-A4hi6xDz6zkGhzT-7pTfDLUw6blCHI" },
  ],
} as never;
