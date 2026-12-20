/**
 * Install offer policy (ADR-0009 §8): one quiet row, from the second visit,
 * dismissed once and for good. The browser wiring lives in `boot.ts`; this
 * module is the decision and the three namespaced keys behind it.
 */
import { readEnvelope, writeEnvelope, type KeyValueStore } from "./storage";

export const VISITS_KEY = "lucky-elsa.visits.v1";
export const INSTALL_KEY = "lucky-elsa.install.v1";
export const SESSION_KEY = "lucky-elsa.session.v1";

export interface InstallFacts {
  readonly visits: number;
  readonly dismissed: boolean;
  readonly standalone: boolean;
  readonly hasPrompt: boolean;
  readonly ios: boolean;
  readonly iosSheetShown: boolean;
}

export interface InstallEnvironment {
  readonly standalone: boolean;
  readonly hasPrompt: boolean;
  readonly ios: boolean;
}

/** A visit is counted at most once per tab session. */
export function nextVisitCount(
  previous: number,
  countedThisSession: boolean,
): { readonly visits: number; readonly counted: boolean } {
  if (countedThisSession) return { visits: previous, counted: false };
  return { visits: previous + 1, counted: true };
}

export function shouldOfferInstall(facts: InstallFacts): boolean {
  if (facts.visits < 2) return false;
  if (facts.dismissed || facts.standalone) return false;
  return facts.hasPrompt || facts.ios;
}

export function shouldOfferIosSheet(facts: InstallFacts): boolean {
  return shouldOfferInstall(facts) && facts.ios && !facts.iosSheetShown;
}

interface InstallRecord {
  readonly dismissed: boolean;
  readonly iosShown: boolean;
}

function parseInstallRecord(raw: unknown): InstallRecord | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const record = raw as { readonly dismissed?: unknown; readonly iosShown?: unknown };
  return {
    dismissed: record.dismissed === true,
    iosShown: record.iosShown === true,
  };
}

function parseCount(raw: unknown): number | null {
  return typeof raw === "number" && Number.isInteger(raw) && raw >= 0 ? raw : null;
}

export class InstallStore {
  readonly #storage: KeyValueStore;
  readonly #session: KeyValueStore;

  constructor(ports: { readonly storage: KeyValueStore; readonly session: KeyValueStore }) {
    this.#storage = ports.storage;
    this.#session = ports.session;
  }

  visit(): number {
    const countedThisSession = this.#session.getItem(SESSION_KEY) !== null;
    const next = nextVisitCount(this.#visits(), countedThisSession);
    this.#writeVisits(next.visits);
    if (next.counted) {
      try {
        this.#session.setItem(SESSION_KEY, "1");
      } catch {
        // A refusing sessionStorage only means the visit counts again next tab.
      }
    }
    return next.visits;
  }

  dismiss(): void {
    const record = this.#installRecord();
    this.#writeVisits(this.#visits());
    writeEnvelope(this.#storage, INSTALL_KEY, { ...record, dismissed: true });
  }

  markIosShown(): void {
    const record = this.#installRecord();
    writeEnvelope(this.#storage, INSTALL_KEY, { ...record, iosShown: true });
  }

  facts(environment: InstallEnvironment): InstallFacts {
    const record = this.#installRecord();
    return {
      visits: this.#visits(),
      dismissed: record.dismissed,
      standalone: environment.standalone,
      hasPrompt: environment.hasPrompt,
      ios: environment.ios,
      iosSheetShown: record.iosShown,
    };
  }

  #visits(): number {
    return readEnvelope(this.#storage, VISITS_KEY, parseCount) ?? 0;
  }

  #writeVisits(visits: number): void {
    writeEnvelope(this.#storage, VISITS_KEY, visits);
  }

  #installRecord(): InstallRecord {
    return (
      readEnvelope(this.#storage, INSTALL_KEY, parseInstallRecord) ?? {
        dismissed: false,
        iosShown: false,
      }
    );
  }
}
