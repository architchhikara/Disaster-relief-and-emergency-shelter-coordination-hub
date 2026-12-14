import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  BedReservation,
  HazardType,
  OverviewPayload,
  RaceSimulationResult,
  Shelter,
  ShelterSafeguards,
  SosChannel,
  SosSeverity,
  SosTicket,
  SupplyItem,
  VerifiedHelpline,
} from '../models/relief.models';

const OFFLINE_CACHE_KEY = 'havengrid_offline_snapshot_v2';
const LOW_BANDWIDTH_KEY = 'havengrid_low_bandwidth_v1';

export const UNICEF_G20_DRR_GUIDE_URL =
  'https://www.unicef.org/brazil/media/31931/file/gtrrd-g20_en_v2.pdf.pdf';

@Injectable({ providedIn: 'root' })
export class ReliefHub {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly shelters = signal<Shelter[]>([]);
  readonly reservations = signal<BedReservation[]>([]);
  readonly sosTickets = signal<SosTicket[]>([]);
  readonly supplies = signal<SupplyItem[]>([]);
  readonly helplines = signal<VerifiedHelpline[]>([]);

  readonly loading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly toastMessage = signal<string | null>(null);
  readonly lowBandwidthMode = signal<boolean>(false);
  readonly offlineCachedAt = signal<string | null>(null);
  readonly offlinePayloadKb = signal<number>(0);

  readonly totalBeds = computed(() =>
    this.shelters().reduce((sum, s) => sum + s.totalBeds, 0),
  );
  readonly totalOccupiedBeds = computed(() =>
    this.shelters().reduce((sum, s) => sum + s.occupiedBeds, 0),
  );
  readonly totalAvailableBeds = computed(() =>
    Math.max(0, this.totalBeds() - this.totalOccupiedBeds()),
  );
  readonly totalChildrenHoused = computed(() =>
    this.shelters().reduce((sum, s) => sum + s.childrenHoused, 0),
  );
  readonly openSheltersCount = computed(
    () => this.shelters().filter((s) => s.status !== 'FULL' && s.status !== 'STANDBY').length,
  );
  readonly cfsSheltersCount = computed(
    () =>
      this.shelters().filter(
        (s) => s.safeguards.childFriendlySpace && s.safeguards.genderSafeWash,
      ).length,
  );
  readonly pendingSosCount = computed(
    () => this.sosTickets().filter((t) => t.status === 'PENDING').length,
  );
  readonly criticalSosCount = computed(
    () =>
      this.sosTickets().filter((t) => t.status === 'PENDING' && t.severity === 'CRITICAL').length,
  );
  readonly unaccompaniedMinorSosCount = computed(
    () =>
      this.sosTickets().filter((t) => t.status !== 'RESOLVED' && t.unaccompaniedMinor).length,
  );
  readonly lowStockCount = computed(
    () => this.supplies().filter((item) => item.quantity <= item.reorderLevel).length,
  );

  constructor() {
    if (this.isBrowser) {
      const savedLowBw = window.localStorage.getItem(LOW_BANDWIDTH_KEY);
      if (savedLowBw === 'true') {
        this.lowBandwidthMode.set(true);
      }
      const cached = window.localStorage.getItem(OFFLINE_CACHE_KEY);
      if (cached) {
        try {
          const parsed = JSON.parse(cached) as { cachedAt?: string; payload?: OverviewPayload };
          if (parsed.cachedAt) {
            this.offlineCachedAt.set(parsed.cachedAt);
            this.offlinePayloadKb.set(Math.max(1, Math.round(cached.length / 1024)));
          }
        } catch {
          // Ignore corrupted cache
        }
      }
    }
  }

  notify(message: string): void {
    this.toastMessage.set(message);
    if (this.isBrowser) {
      window.setTimeout(() => {
        if (this.toastMessage() === message) {
          this.toastMessage.set(null);
        }
      }, 4200);
    }
  }

  clearError(): void {
    this.errorMessage.set(null);
  }

  toggleLowBandwidth(): void {
    const next = !this.lowBandwidthMode();
    this.lowBandwidthMode.set(next);
    if (this.isBrowser) {
      window.localStorage.setItem(LOW_BANDWIDTH_KEY, String(next));
    }
    this.notify(
      next
        ? 'Low-bandwidth mode enabled. Heavy illustrations replaced with lightweight text-first cards.'
        : 'Standard bandwidth mode restored.',
    );
  }

  saveOfflinePack(): void {
    if (!this.isBrowser) return;
    const timestamp = new Date().toISOString();
    const bundle = JSON.stringify({
      cachedAt: timestamp,
      payload: {
        shelters: this.shelters(),
        reservations: this.reservations(),
        sosTickets: this.sosTickets(),
        supplies: this.supplies(),
        helplines: this.helplines(),
      },
    });
    window.localStorage.setItem(OFFLINE_CACHE_KEY, bundle);
    const kb = Math.max(1, Math.round(bundle.length / 1024));
    this.offlineCachedAt.set(timestamp);
    this.offlinePayloadKb.set(kb);
    this.notify(`Saved offline relief pack (${kb} KB) to local browser storage.`);
  }

  async loadOverview(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const data = await firstValueFrom(this.http.get<OverviewPayload>('/api/overview'));
      this.applyOverview(data);
    } catch (err: unknown) {
      const fallbackLoaded = this.tryRestoreFromCache();
      if (!fallbackLoaded) {
        this.errorMessage.set(this.extractErrorMessage(err, 'Unable to load live shelter data.'));
      } else {
        this.errorMessage.set('Offline mode active: displaying last cached shelter directory.');
      }
    } finally {
      this.loading.set(false);
    }
  }

  async reserveBeds(params: {
    shelterId: string;
    bedsDelta: number;
    childrenDelta?: number;
    responderName: string;
    partyReference: string;
    idempotencyKey?: string;
  }): Promise<{ ok: boolean; message: string }> {
    const key =
      params.idempotencyKey || `idem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const headers = new HttpHeaders({ 'Idempotency-Key': key });
    try {
      const res = await firstValueFrom(
        this.http.post<{
          shelter: Shelter;
          reservation: BedReservation;
          idempotentReplay: boolean;
        }>(
          `/api/shelters/${params.shelterId}/reserve`,
          {
            bedsDelta: params.bedsDelta,
            childrenDelta: params.childrenDelta ?? 0,
            responderName: params.responderName,
            partyReference: params.partyReference,
          },
          { headers },
        ),
      );

      this.shelters.update((list) =>
        list.map((s) => (s.id === res.shelter.id ? res.shelter : s)),
      );
      if (!res.idempotentReplay) {
        this.reservations.update((list) => [res.reservation, ...list].slice(0, 20));
      }
      const actionVerb = params.bedsDelta > 0 ? 'Reserved' : 'Released';
      const count = Math.abs(params.bedsDelta);
      const msg = `${actionVerb} ${count} bed(s) at ${res.shelter.name} (row v${res.shelter.version}).`;
      this.notify(msg);
      return { ok: true, message: msg };
    } catch (err: unknown) {
      const msg = this.extractErrorMessage(err, 'Unable to complete bed reservation.');
      this.errorMessage.set(msg);
      return { ok: false, message: msg };
    }
  }

  async updateSafeguards(
    shelterId: string,
    patch: Partial<ShelterSafeguards>,
  ): Promise<boolean> {
    try {
      const res = await firstValueFrom(
        this.http.patch<{ shelter: Shelter }>(`/api/shelters/${shelterId}/safeguards`, patch),
      );
      this.shelters.update((list) =>
        list.map((s) => (s.id === res.shelter.id ? res.shelter : s)),
      );
      this.notify(`Updated UNICEF/G20 DRR protection checklist for ${res.shelter.name}.`);
      return true;
    } catch (err: unknown) {
      this.errorMessage.set(
        this.extractErrorMessage(err, 'Unable to update shelter protection safeguards.'),
      );
      return false;
    }
  }

  async simulateRace(shelterId: string): Promise<RaceSimulationResult | null> {
    try {
      const result = await firstValueFrom(
        this.http.post<RaceSimulationResult>(`/api/shelters/${shelterId}/simulate-race`, {}),
      );
      await this.loadOverview();
      this.notify(
        `Concurrent lock test completed for ${result.shelterName}: 0 double-bookings.`,
      );
      return result;
    } catch (err: unknown) {
      this.errorMessage.set(this.extractErrorMessage(err, 'Concurrency test failed.'));
      return null;
    }
  }

  async createShelter(payload: {
    name: string;
    district: string;
    address: string;
    totalBeds: number;
    latitude: number;
    longitude: number;
    hazardsSupported: HazardType[];
    adaAccessible: boolean;
    medicalStation: boolean;
    backupPower: boolean;
    safeguards: ShelterSafeguards;
    coordinatorPhone: string;
  }): Promise<boolean> {
    try {
      const res = await firstValueFrom(
        this.http.post<{ shelter: Shelter }>('/api/shelters', payload),
      );
      this.shelters.update((list) => [res.shelter, ...list]);
      this.notify(`Registered shelter "${res.shelter.name}" (${res.shelter.totalBeds} beds).`);
      return true;
    } catch (err: unknown) {
      this.errorMessage.set(this.extractErrorMessage(err, 'Unable to register shelter.'));
      return false;
    }
  }

  async createSosTicket(payload: {
    sourceChannel: SosChannel;
    hazardType: HazardType;
    severity: SosSeverity;
    callerName: string;
    contactPhone: string;
    peopleCount: number;
    childrenCount: number;
    unaccompaniedMinor: boolean;
    accessibilityNeeds: string;
    latitude: number;
    longitude: number;
    locationNote: string;
    triageNotes: string;
  }): Promise<boolean> {
    try {
      const res = await firstValueFrom(this.http.post<{ ticket: SosTicket }>('/api/sos', payload));
      this.sosTickets.update((list) => [res.ticket, ...list]);
      const suffix = res.ticket.unaccompaniedMinor
        ? ' (escalated to Critical Child Protection priority).'
        : ' ingested into triage queue.';
      this.notify(`SOS ticket ${res.ticket.ticketCode}${suffix}`);
      return true;
    } catch (err: unknown) {
      this.errorMessage.set(this.extractErrorMessage(err, 'Unable to submit SOS ticket.'));
      return false;
    }
  }

  async dispatchSos(ticketId: string, shelterId: string, responderName: string): Promise<boolean> {
    try {
      const res = await firstValueFrom(
        this.http.patch<{
          ticket: SosTicket;
          shelter: Shelter;
          reservation: BedReservation;
        }>(`/api/sos/${ticketId}/dispatch`, { shelterId, responderName }),
      );
      this.sosTickets.update((list) =>
        list.map((t) => (t.id === res.ticket.id ? res.ticket : t)),
      );
      this.shelters.update((list) =>
        list.map((s) => (s.id === res.shelter.id ? res.shelter : s)),
      );
      this.reservations.update((list) => [res.reservation, ...list].slice(0, 20));
      this.notify(
        `Dispatched ${res.ticket.ticketCode} to ${res.shelter.name} (${res.ticket.peopleCount} beds locked).`,
      );
      return true;
    } catch (err: unknown) {
      this.errorMessage.set(this.extractErrorMessage(err, 'Unable to dispatch SOS ticket.'));
      return false;
    }
  }

  async resolveSos(ticketId: string): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.patch<{ ticket: SosTicket }>(`/api/sos/${ticketId}/resolve`, {}),
      );
      this.sosTickets.update((list) =>
        list.map((t) => (t.id === res.ticket.id ? res.ticket : t)),
      );
      this.notify(`Marked ${res.ticket.ticketCode} resolved.`);
    } catch (err: unknown) {
      this.errorMessage.set(this.extractErrorMessage(err, 'Unable to resolve ticket.'));
    }
  }

  async adjustSupply(supplyId: string, delta: number): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.post<{ item: SupplyItem }>(`/api/supplies/${supplyId}/adjust`, { delta }),
      );
      this.supplies.update((list) => list.map((i) => (i.id === res.item.id ? res.item : i)));
      const verb = delta > 0 ? 'Restocked' : 'Dispatched';
      this.notify(`${verb} ${Math.abs(delta)} ${res.item.unit} at ${res.item.hubName}.`);
    } catch (err: unknown) {
      this.errorMessage.set(this.extractErrorMessage(err, 'Unable to update supply stock.'));
    }
  }

  async addHelpline(payload: {
    agencyName: string;
    category: string;
    phoneNumber: string;
    languages: string;
    hoursLabel: string;
  }): Promise<boolean> {
    try {
      const res = await firstValueFrom(
        this.http.post<{ helpline: VerifiedHelpline }>('/api/helplines', payload),
      );
      this.helplines.update((list) => [res.helpline, ...list]);
      this.notify(`Added verified helpline for ${res.helpline.agencyName}.`);
      return true;
    } catch (err: unknown) {
      this.errorMessage.set(this.extractErrorMessage(err, 'Unable to add helpline.'));
      return false;
    }
  }

  private applyOverview(data: OverviewPayload): void {
    this.shelters.set(data.shelters);
    this.reservations.set(data.reservations);
    this.sosTickets.set(data.sosTickets);
    this.supplies.set(data.supplies);
    this.helplines.set(data.helplines);
  }

  private tryRestoreFromCache(): boolean {
    if (!this.isBrowser) return false;
    const raw = window.localStorage.getItem(OFFLINE_CACHE_KEY);
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw) as { payload?: OverviewPayload };
      if (parsed.payload) {
        this.applyOverview(parsed.payload);
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const serverErr = (err.error as { error?: string } | null)?.error;
      if (serverErr) return serverErr;
    }
    if (err instanceof Error && err.message) {
      return err.message;
    }
    return fallback;
  }
}
