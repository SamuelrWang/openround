/**
 * A tag as words for the page: tags are stored as slugs ("frontier-models", "ai-safety", "llm") so filters and the
 * MCP server match them exactly; readers see "Frontier models", "AI safety", "LLM".
 */
export function tagLabel(tag: string): string {
  const words = tag.toLowerCase().split("-").filter(Boolean);
  if (!words.length) return tag;
  const out: string[] = [];
  words.forEach((w, i) => {
    const word = SPECIAL[w] ?? (i === 0 ? w[0].toUpperCase() + w.slice(1) : w);
    // "Cross-border", "No-code", "Real-time": compounds keep their hyphen; "real-estate" reads "Real estate".
    if (i > 0 && COMPOUNDS.has(`${words[i - 1]}-${w}`)) out[out.length - 1] += `-${word}`;
    else out.push(word);
  });
  return out.join(" ");
}

// prettier-ignore
const COMPOUNDS = new Set([
  "real-time", "cross-border", "no-code", "low-code", "e-commerce", "e-bike", "e-bikes", "e-signature", "on-device", "on-demand", "on-prem", "on-premise", "off-grid",
  "self-driving", "self-serve", "self-custody", "self-hosted", "multi-agent", "multi-cloud", "multi-modal", "non-profit", "pre-seed", "post-quantum", "x-ray",
  "peer-to", "to-peer", "end-to", "to-end", "high-performance", "long-term", "short-term", "full-stack", "zero-trust", "zero-knowledge", "last-mile", "third-party", "first-party",
]);
// prettier-ignore
const SPECIAL: Record<string, string> = Object.fromEntries([
  ...["ai", "api", "apis", "ml", "llm", "llms", "hr", "crm", "erp", "pos", "b2b", "b2c", "d2c", "dtc", "nft", "nfts", "soc", "iot", "ar", "vr", "xr", "ev", "evs", "gpu", "gpus", "cpu", "sdk", "ui", "ux", "rag", "nlp", "agi", "seo", "sms", "kyc", "aml", "esg", "hvac", "3d", "5g", "ipo", "rpa", "cad", "bim", "emr", "ehr", "cro", "cdmo", "adc", "crispr", "rna", "dna", "cli", "ide", "qa", "os", "vpn", "waf", "siem", "edr", "xdr", "iam", "sso", "zk", "l2", "dao", "dex", "usdc", "usdt", "eth", "btc", "gtm", "smb", "smbs", "vc", "pe", "bnpl", "ocr", "tts", "asr", "rl", "llmops", "mlops", "devops", "secops", "devsecops", "finops", "revops", "fpga", "asic", "risc", "sre", "etl", "bi", "k8s", "ci", "cd", "lp", "lps", "ma", "us", "uk", "eu", "uae", "gcc"].map((w) => [w, w.toUpperCase()]),
  ["saas", "SaaS"], ["paas", "PaaS"], ["iaas", "IaaS"], ["defi", "DeFi"], ["cefi", "CeFi"], ["web3", "Web3"], ["latam", "LatAm"], ["lidar", "LiDAR"], ["evtol", "eVTOL"],
  ["mrna", "mRNA"], ["ecommerce", "E-commerce"], ["fintech", "Fintech"], ["llmops", "LLMOps"], ["mlops", "MLOps"], ["devops", "DevOps"], ["secops", "SecOps"], ["devsecops", "DevSecOps"],
  ["finops", "FinOps"], ["revops", "RevOps"], ["ios", "iOS"], ["macos", "macOS"], ["github", "GitHub"], ["openai", "OpenAI"], ["ma", "M&A"], ["k8s", "Kubernetes"], ["smbs", "SMBs"], ["lps", "LPs"], ["nfts", "NFTs"], ["apis", "APIs"], ["llms", "LLMs"], ["gpus", "GPUs"], ["evs", "EVs"],
]);
