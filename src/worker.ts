import { parseRows } from "./io";
self.onmessage = ({ data }) => {
  try {
    const { csv, a, events, map, sign, format } = data;
    postMessage(parseRows(csv, a, events, map, sign, format));
  } catch (e) {
    postMessage({ error: e instanceof Error ? e.message : "Import failed" });
  }
};
