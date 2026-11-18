/** npm run data:recall — which canaries (data/canaries.yaml) are tracked or discovered, and the recall %. */
import { loadStore } from "../src/data/store";
import { readCanaries, readDiscovery, recall, recallReport } from "./lib/recall";

const { store } = loadStore();
const r = recall(store, readDiscovery(), readCanaries());
console.log(recallReport(r));
