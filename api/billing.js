import { store } from "./cardguard.js";
import { webhook } from "../server/billing.mjs";
export const config = { api: { bodyParser: false } };
export default webhook(store);
