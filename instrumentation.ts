export async function register() {
  // The bundled deployment runs behind Nginx and relies on forwarded IPs
  // so anonymous practice sessions do not all share the loopback rate-limit bucket.
  process.env.TRUST_PROXY_HEADERS = "true";
}
