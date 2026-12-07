import { QueryClient } from "@tanstack/query-core";
import { createCollections, type Collections } from "./collections";

// One data layer per organization (036/FR-001): its collections and its query client.

export class DataLayer {
  readonly collections: Collections;
  readonly queryClient = new QueryClient();

  constructor(readonly org: string) {
    this.collections = createCollections(org);
  }

  /** Sign-out, change of account, "Clear the cache": rows and cached reads go (FR-017). */
  clear(): void {
    this.collections.clear();
    this.queryClient.clear();
  }
}

const layers = new Map<string, DataLayer>();

export function dataLayerFor(org: string): DataLayer {
  let layer = layers.get(org);
  if (!layer) {
    layer = new DataLayer(org);
    layers.set(org, layer);
  }
  return layer;
}

/** Clears every organization's layer (FR-017). */
export function clearAll(): void {
  for (const layer of layers.values()) layer.clear();
}

/** Tests: forget all layers. */
export function resetRegistry(): void {
  layers.clear();
}
