import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { Shelter, SosSeverity, SosStatus, SosTicket } from '../models/relief.models';
import { ReliefHub } from '../services/relief-hub';

@Component({
  selector: 'app-sos-triage-view',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <section class="rounded-2xl border border-[#dadce0] bg-white">
        <div class="flex flex-wrap items-center justify-between gap-4 border-b border-[#dadce0] px-5 py-4">
          <div>
            <h2 class="text-base font-semibold text-[#1f1f1f]">
              SOS Triage &amp; Child Protection Dispatch Queue
            </h2>
            <p class="text-xs text-[#444746]">
              SMS webhooks, mobile alerts, and field radio intakes — prioritizing unaccompanied minors &amp; Child-Safe shelters
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <div class="flex items-center gap-1 rounded-full bg-[#eef3f8] p-1">
              @for (tab of statusTabs; track tab.value) {
                <button
                  type="button"
                  (click)="statusFilter.set(tab.value)"
                  class="rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                  [class]="statusFilter() === tab.value ? 'bg-white text-[#1f1f1f] shadow-xs' : 'text-[#444746] hover:text-[#1f1f1f]'"
                >
                  {{ tab.label }}
                </button>
              }
            </div>

            <button
              type="button"
              (click)="openSosModal.emit()"
              class="inline-flex items-center gap-1.5 rounded-full bg-[#c5221f] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#a50e0e]"
            >
              <mat-icon class="!text-[16px] !h-4 !w-4">add_alert</mat-icon>
              <span>Ingest SOS / Webhook</span>
            </button>
          </div>
        </div>

        <div class="divide-y divide-[#dadce0]">
          @for (ticket of filteredTickets(); track ticket.id) {
            <article class="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
              <div class="min-w-0 flex-1 space-y-1.5">
                <div class="flex flex-wrap items-center gap-2 text-xs">
                  <span class="font-mono font-semibold text-[#1f1f1f]">{{ ticket.ticketCode }}</span>
                  <span class="text-[#dadce0]" aria-hidden="true">&middot;</span>
                  <span class="font-semibold" [class]="severityClass(ticket.severity)">
                    {{ severityLabel(ticket.severity) }}
                  </span>
                  @if (ticket.unaccompaniedMinor) {
                    <span class="text-[#dadce0]" aria-hidden="true">&middot;</span>
                    <span class="inline-flex items-center gap-1 font-semibold text-[#c5221f]">
                      <mat-icon class="!text-[14px] !h-3.5 !w-3.5">escalator_warning</mat-icon>
                      <span>Unaccompanied Minor — Child Protection Priority</span>
                    </span>
                  }
                  <span class="text-[#dadce0]" aria-hidden="true">&middot;</span>
                  <span class="text-[#444746]">{{ formatHazard(ticket.hazardType) }}</span>
                  <span class="text-[#dadce0]" aria-hidden="true">&middot;</span>
                  <span class="text-[#5f6368]">{{ formatChannel(ticket.sourceChannel) }}</span>
                  <span class="text-[#dadce0]" aria-hidden="true">&middot;</span>
                  <span class="font-mono text-[#1f1f1f] tabular-nums">
                    {{ ticket.peopleCount }} total ({{ ticket.childrenCount }} minors)
                  </span>
                </div>

                <h3 class="text-sm font-semibold text-[#1f1f1f]">
                  {{ ticket.callerName }} — {{ ticket.locationNote }}
                </h3>
                <p class="max-w-3xl text-xs leading-relaxed text-[#444746]">
                  {{ ticket.triageNotes }}
                </p>

                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs text-[#5f6368]">
                  <span class="font-mono tabular-nums">{{ ticket.contactPhone }}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span class="font-mono tabular-nums">
                    {{ ticket.latitude.toFixed(4) }}°N, {{ ticket.longitude.toFixed(4) }}°W
                  </span>
                  <span aria-hidden="true">&middot;</span>
                  <span class="text-[#1f1f1f]">Care: {{ ticket.accessibilityNeeds }}</span>
                  @if (ticket.assignedShelterName) {
                    <span aria-hidden="true">&middot;</span>
                    <span class="font-medium text-[#137333]">
                      Assigned: {{ ticket.assignedShelterName }}
                    </span>
                  }
                </div>
              </div>

              <!-- Dispatch Controls -->
              <div class="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center lg:w-[370px] lg:justify-end">
                @if (ticket.status === 'PENDING') {
                  <select
                    [value]="selectedShelterFor(ticket)"
                    (change)="onSelectShelter(ticket.id, $event)"
                    aria-label="Choose shelter to assign"
                    class="w-full rounded-xl border border-[#dadce0] bg-white px-2.5 py-2 text-xs text-[#1f1f1f] sm:w-52"
                  >
                    @for (shelter of hub.shelters(); track shelter.id) {
                      <option [value]="shelter.id">
                        {{ shelterOptionLabel(shelter) }}
                      </option>
                    }
                  </select>

                  <button
                    type="button"
                    (click)="dispatchTicket(ticket)"
                    [disabled]="busyTicketId() === ticket.id"
                    class="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1a73e8] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#1557b0] disabled:opacity-50"
                  >
                    <mat-icon class="!text-[16px] !h-4 !w-4">send</mat-icon>
                    <span>Assign &amp; Lock Beds</span>
                  </button>
                } @else if (ticket.status === 'DISPATCHED') {
                  <span class="text-xs font-semibold text-[#137333] whitespace-nowrap shrink-0">Dispatched</span>
                  <button
                    type="button"
                    (click)="resolveTicket(ticket.id)"
                    class="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#dadce0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1f1f1f] whitespace-nowrap shrink-0 transition-colors hover:bg-[#eef3f8]"
                  >
                    <mat-icon class="!text-[16px] !h-4 !w-4 text-[#137333]">task_alt</mat-icon>
                    <span>Mark Resolved</span>
                  </button>
                } @else {
                  <span class="inline-flex items-center gap-1 text-xs font-medium text-[#5f6368]">
                    <mat-icon class="!text-[16px] !h-4 !w-4 text-[#137333]">check_circle</mat-icon>
                    <span>Resolved</span>
                  </span>
                }
              </div>
            </article>
          } @empty {
            <div class="px-5 py-12 text-center">
              <p class="text-sm font-medium text-[#1f1f1f]">No SOS tickets in this queue</p>
              <p class="mt-1 text-xs text-[#5f6368]">
                Switch filter status above or ingest a new emergency field report.
              </p>
            </div>
          }
        </div>
      </section>
    </div>
  `,
})
export class SosTriageView {
  readonly hub = inject(ReliefHub);
  readonly openSosModal = output<void>();

  readonly statusFilter = signal<'ALL' | SosStatus>('ALL');
  readonly busyTicketId = signal<string | null>(null);
  private readonly chosenShelters = signal<Record<string, string>>({});

  readonly statusTabs: readonly { label: string; value: 'ALL' | SosStatus }[] = [
    { label: 'All Tickets', value: 'ALL' },
    { label: 'Pending', value: 'PENDING' },
    { label: 'Dispatched', value: 'DISPATCHED' },
    { label: 'Resolved', value: 'RESOLVED' },
  ];

  readonly filteredTickets = computed(() => {
    const filter = this.statusFilter();
    return this.hub.sosTickets().filter((t) => filter === 'ALL' || t.status === filter);
  });

  /**
   * Smartly prioritizes Child-Friendly Space + Gender-Safe WASH shelters when
   * children or unaccompanied minors are present in the SOS ticket.
   */
  selectedShelterFor(ticket: SosTicket): string {
    const map = this.chosenShelters();
    if (map[ticket.id]) return map[ticket.id];

    const eligible = this.hub
      .shelters()
      .filter((s: Shelter) => s.totalBeds - s.occupiedBeds >= ticket.peopleCount);

    if (ticket.childrenCount > 0 || ticket.unaccompaniedMinor) {
      const childSafeMatch = eligible.find(
        (s) =>
          s.safeguards.childFriendlySpace &&
          s.safeguards.genderSafeWash &&
          (!ticket.unaccompaniedMinor || s.safeguards.mhpssSupport),
      );
      if (childSafeMatch) return childSafeMatch.id;
    }

    return eligible[0]?.id ?? this.hub.shelters()[0]?.id ?? '';
  }

  shelterOptionLabel(shelter: Shelter): string {
    const free = shelter.totalBeds - shelter.occupiedBeds;
    const tag =
      shelter.safeguards.childFriendlySpace && shelter.safeguards.genderSafeWash
        ? ' · CFS+WASH'
        : '';
    return `${shelter.name} (${free} free${tag})`;
  }

  onSelectShelter(ticketId: string, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.chosenShelters.update((current) => ({ ...current, [ticketId]: value }));
  }

  async dispatchTicket(ticket: SosTicket): Promise<void> {
    const shelterId = this.selectedShelterFor(ticket);
    if (!shelterId) return;
    this.busyTicketId.set(ticket.id);
    await this.hub.dispatchSos(ticket.id, shelterId, 'EOC Child Protection Coordinator');
    this.busyTicketId.set(null);
  }

  async resolveTicket(ticketId: string): Promise<void> {
    await this.hub.resolveSos(ticketId);
  }

  severityLabel(sev: SosSeverity): string {
    switch (sev) {
      case 'CRITICAL':
        return 'Critical Priority';
      case 'URGENT':
        return 'Urgent';
      case 'STANDARD':
        return 'Standard';
    }
  }

  severityClass(sev: SosSeverity): string {
    switch (sev) {
      case 'CRITICAL':
        return 'text-[#c5221f]';
      case 'URGENT':
        return 'text-[#b06000]';
      case 'STANDARD':
        return 'text-[#444746]';
    }
  }

  formatHazard(hazard: string): string {
    return hazard.charAt(0) + hazard.slice(1).toLowerCase();
  }

  formatChannel(channel: string): string {
    if (channel === 'SMS_WEBHOOK') return 'SMS Webhook';
    if (channel === 'FIELD_RADIO') return 'Field Radio';
    return 'Mobile App';
  }
}
