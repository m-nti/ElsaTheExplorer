/**
 * Catalogue state — the entrance hall's one data source (#14).
 *
 * Initial state is `loading`, so the shell paints immediately with a disabled
 * CTA. `load()` is deliberately fire-and-forget from `onMount`: no component
 * awaits it before rendering. Empty and Error are separate phases because the
 * stage copy, seal and announcement differ.
 */
import { coverPhoto, type CataloguePhoto } from "$lib/domain/catalogue";
import { loadCatalogue, type LoadOptions } from "$lib/io/catalogue";

export type CataloguePhase = "loading" | "ready" | "empty" | "error";

export class CatalogueStore {
  phase = $state<CataloguePhase>("loading");
  photos = $state<readonly CataloguePhoto[]>([]);
  generated = $state("");
  dropped = $state(0);
  /** GDD R8 arrivals; 0 until persistence supplies the previous stamp. */
  newCount = $state(0);

  get total(): number {
    return this.photos.length;
  }

  get ready(): boolean {
    return this.phase === "ready" && this.photos.length > 0;
  }

  get ctaDisabled(): boolean {
    return !this.ready;
  }

  get cover(): CataloguePhoto | null {
    return coverPhoto(this.photos);
  }

  has(id: string): boolean {
    return this.photos.some((photo) => photo.id === id);
  }

  async load(options: LoadOptions = {}): Promise<void> {
    this.phase = "loading";
    this.newCount = 0;

    const result = await loadCatalogue(options);
    if (!result.ok) {
      this.photos = [];
      this.generated = "";
      this.dropped = 0;
      this.phase = "error";
      return;
    }

    this.photos = result.catalogue.photos;
    this.generated = result.catalogue.generated;
    this.dropped = result.catalogue.dropped;
    this.phase = this.photos.length > 0 ? "ready" : "empty";
  }

  setArrivals(count: number): void {
    this.newCount = Math.max(0, Math.trunc(count));
  }

  clearZuwachs(): void {
    this.newCount = 0;
  }
}

export const catalogue = new CatalogueStore();
