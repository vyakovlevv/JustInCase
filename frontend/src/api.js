// HTTP client for the Go backend

const BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8080";

async function get(path) {
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
  return res.json();
}

export async function fetchConfig() {
  return get("/api/config");
}

export async function fetchContractABI() {
  return get("/api/contract/abi");
}
