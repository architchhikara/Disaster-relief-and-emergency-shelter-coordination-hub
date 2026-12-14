import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import type {
  HazardType,
  RaceSimulationResult,
  Shelter,
  ShelterSafeguards,
  SosTicket,
} from '../models/relief.models';
import { ReliefHub } from '../services/relief-hub';
import { SectorMap } from './sector-map';

interface SafeguardItem {
  readonly key: keyof ShelterSafeguards;
  readonly label: string;
  readonly detail: string;
}

@Component({
  selector: 'app-operations-view',
  imports: [ReactiveFormsModule, MatIconModule, SectorMap],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- 4-Column Operational Summary Strip (Material 3 Surface Container) -->
      <section class="grid grid-cols-1 divide-y divide-[#dadce0] rounded-2xl border border-[#dadce0] bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div class="px-5 py-4">
          <div class="text-xs font-medium text-[#444746]">Available Shelter Beds</div>
          <div class="mt-1.5 flex items-baseline gap-2">
            <span class="font-mono text-2xl font-semibold text-[#1f1f1f] tabular-nums">
              {{ hub.totalAvailableBeds() }}
            </span>
            <span class="text-xs text-[#5f6368] tabular-nums">
              of {{ hub.totalBeds() }} total
            </span>
          </div>
          <div class="mt-1 text-xs text-[#137333] tabular-nums">
            {{ occupancyPct() }}% occupied · {{ hub.totalChildrenHoused() }} minors sheltered
          </div>
        </div>

        <div class="px-5 py-4">
          <div class="text-xs font-medium text-[#444746]">Child-Safe Verified Shelters</div>
          <div class="mt-1.5 flex items-baseline gap-2">
            <span class="font-mono text-2xl font-semibold text-[#1a73e8] tabular-nums">
              {{ hub.cfsSheltersCount() }}
            </span>
            <span class="text-xs text-[#5f6368] tabular-nums">
              / {{ hub.shelters().length }} sites
            </span>
          </div>
          <div class="mt-1 text-xs text-[#444746]">
            CFS + Gender-Safe WASH (UNICEF / G20)
          </div>
        </div>

        <div class="px-5 py-4">
          <div class="text-xs font-medium text-[#444746]">Pending SOS &amp; Child Protection</div>
          <div class="mt-1.5 flex items-baseline gap-2">
            <span
              class="font-mono text-2xl font-semibold tabular-nums"
              [class]="hub.criticalSosCount() > 0 ? 'text-[#c5221f]' : 'text-[#1f1f1f]'"
            >
              {{ hub.pendingSosCount() }}
            </span>
            <span class="text-xs text-[#5f6368]">unassigned</span>
          </div>
          <div
            class="mt-1 text-xs"
            [class]="hub.unaccompaniedMinorSosCount() > 0 ? 'font-semibold text-[#c5221f]' : 'text-[#444746]'"
          >
            {{ hub.unaccompaniedMinorSosCount() }} unaccompanied minor alert(s)
          </div>
        </div>

        <div class="px-5 py-4">
          <div class="text-xs font-medium text-[#444746]">WASH &amp; Supply Reorder Alerts</div>
          <div class="mt-1.5 flex items-baseline gap-2">
            <span
              class="font-mono text-2xl font-semibold tabular-nums"
              [class]="hub.lowStockCount() > 0 ? 'text-[#b06000]' : 'text-[#1f1f1f]'"
            >
              {{ hub.lowStockCount() }}
            </span>
            <span class="text-xs text-[#5f6368]">hubs below threshold</span>
          </div>
          <div class="mt-1 text-xs text-[#444746]">
            {{ hub.supplies().length }} water, dignity &amp; CFS items
          </div>
        </div>
      </section>

      <!-- 2-Column Split: Geospatial Map + Selected Shelter Protection & Atomic Check-In -->
      <section class="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <div class="lg:col-span-7">
          <app-sector-map
            [shelters]="hub.shelters()"
            [sosTickets]="hub.sosTickets()"
            [supplies]="hub.supplies()"
            [selectedShelterId]="activeShelter()?.id ?? null"
            (shelterSelected)="selectShelter($event)"
            (sosSelected)="onMapSosClick($event)"
          />
        </div>

        <div class="flex flex-col rounded-2xl border border-[#dadce0] bg-white lg:col-span-5">
          @if (activeShelter(); as shelter) {
            <div class="border-b border-[#dadce0] px-5 py-4">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <div class="text-xs text-[#5f6368]">
                    <span>{{ shelter.code }}</span>
                    <span class="mx-1.5" aria-hidden="true">&middot;</span>
                    <span>{{ shelter.district }}</span>
                    <span class="mx-1.5" aria-hidden="true">&middot;</span>
                    <span class="font-mono">Row v{{ shelter.version }}</span>
                  </div>
                  <h2 class="mt-1 text-base font-semibold text-[#1f1f1f]">{{ shelter.name }}</h2>
                  <p class="mt-0.5 text-xs text-[#444746]">{{ shelter.address }}</p>
                </div>
                <span class="text-xs font-semibold whitespace-nowrap shrink-0" [class]="statusTextClass(shelter.status)">
                  {{ statusLabel(shelter.status) }}
                </span>
              </div>

              <!-- Capacity Progress & Disaggregated Minor Count -->
              <div class="mt-4">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-medium text-[#1f1f1f] tabular-nums">
                    {{ shelter.totalBeds - shelter.occupiedBeds }} beds open · {{ shelter.childrenHoused }} minors
                  </span>
                  <span class="font-mono text-[#5f6368] tabular-nums">
                    {{ shelter.occupiedBeds }} / {{ shelter.totalBeds }} occupied
                  </span>
                </div>
                <div class="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#eef3f8]">
                  <div
                    class="h-full transition-all duration-150"
                    [class]="barClass(shelter.status)"
                    [style.width.%]="shelterRatio(shelter)"
                  ></div>
                </div>
                <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5f6368]">
                  <span class="font-mono tabular-nums">{{ shelter.latitude.toFixed(4) }}°N, {{ shelter.longitude.toFixed(4) }}°W</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>CCDRR Safeguards: {{ safeguardScore(shelter) }}/6 verified</span>
                </div>
              </div>
            </div>

            <!-- Interactive UNICEF / G20 DRR Shelter Protection Checklist -->
            <div class="border-b border-[#dadce0] bg-[#f8fafd] px-5 py-3.5">
              <div class="flex items-center justify-between">
                <h3 class="text-xs font-semibold text-[#1f1f1f]">
                  UNICEF / G20 DRR Shelter Protection Checklist
                </h3>
                <span class="font-mono text-[11px] font-medium text-[#1a73e8] tabular-nums">
                  {{ safeguardScore(shelter) }}/6 active
                </span>
              </div>
              <div class="mt-2.5 grid grid-cols-2 gap-2">
                @for (item of safeguardItems; track item.key) {
                  @let enabled = shelter.safeguards[item.key];
                  <button
                    type="button"
                    (click)="toggleSafeguard(shelter, item.key)"
                    class="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[11px] transition-colors"
                    [class]="
                      enabled
                        ? 'border-[#a8dab5] bg-white text-[#1f1f1f]'
                        : 'border-[#dadce0] bg-[#f8fafd] text-[#5f6368] hover:bg-white'
                    "
                    [title]="item.detail"
                  >
                    <span class="truncate font-medium">{{ item.label }}</span>
                    <mat-icon
                      class="!text-[15px] !h-4 !w-4 shrink-0"
                      [class]="enabled ? 'text-[#137333]' : 'text-[#9aa0a6]'"
                    >
                      {{ enabled ? 'check_circle' : 'radio_button_unchecked' }}
                    </mat-icon>
                  </button>
                }
              </div>
            </div>

            <!-- Atomic Check-In / Release Form -->
            <form
              [formGroup]="bookingForm"
              (ngSubmit)="submitReservation()"
              class="flex-1 space-y-3.5 px-5 py-4"
            >
              <div class="flex items-center justify-between">
                <h3 class="text-xs font-semibold text-[#1f1f1f]">Atomic Shelter Check-In / Release</h3>
                <div class="flex items-center gap-1 rounded-full bg-[#eef3f8] p-0.5">
                  <button
                    type="button"
                    (click)="bookingMode.set('CHECK_IN')"
                    class="rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                    [class]="bookingMode() === 'CHECK_IN' ? 'bg-white text-[#1f1f1f] shadow-xs' : 'text-[#444746]'"
                  >
                    Reserve
                  </button>
                  <button
                    type="button"
                    (click)="bookingMode.set('RELEASE')"
                    class="rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                    [class]="bookingMode() === 'RELEASE' ? 'bg-white text-[#1f1f1f] shadow-xs' : 'text-[#444746]'"
                  >
                    Release
                  </button>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label for="bedsCount" class="block text-xs font-medium text-[#1f1f1f]">Beds</label>
                  <input
                    id="bedsCount"
                    type="number"
                    min="1"
                    max="50"
                    formControlName="beds"
                    class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 font-mono text-xs text-[#1f1f1f] tabular-nums"
                  />
                </div>
                <div>
                  <label for="childrenDelta" class="block text-xs font-medium text-[#1f1f1f]">Minors</label>
                  <input
                    id="childrenDelta"
                    type="number"
                    min="0"
                    max="50"
                    formControlName="children"
                    class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 font-mono text-xs text-[#1f1f1f] tabular-nums"
                  />
                </div>
                <div class="col-span-2">
                  <label for="responderName" class="block text-xs font-medium text-[#1f1f1f]">Responder / Unit</label>
                  <input
                    id="responderName"
                    type="text"
                    formControlName="responderName"
                    placeholder="e.g., Unit 7A Dispatch"
                    class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 text-xs text-[#1f1f1f]"
                  />
                </div>
              </div>

              <div>
                <label for="partyRef" class="block text-xs font-medium text-[#1f1f1f]">Family / Evacuee Party Reference</label>
                <input
                  id="partyRef"
                  type="text"
                  formControlName="partyReference"
                  placeholder="e.g., Family Intake #512 (Keep Unit Together)"
                  class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 text-xs text-[#1f1f1f]"
                />
              </div>

              <div class="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  [disabled]="bookingForm.invalid || submittingBooking()"
                  class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1a73e8] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#1557b0] disabled:opacity-50"
                >
                  <mat-icon class="!text-[16px] !h-4 !w-4">
                    {{ bookingMode() === 'CHECK_IN' ? 'how_to_reg' : 'logout' }}
                  </mat-icon>
                  <span>{{ bookingMode() === 'CHECK_IN' ? 'Commit Bed Lock' : 'Release Occupancy' }}</span>
                </button>

                <button
                  type="button"
                  (click)="runRaceTest(shelter.id)"
                  [disabled]="runningRace()"
                  class="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#dadce0] bg-white px-3.5 py-2 text-xs font-medium text-[#1f1f1f] whitespace-nowrap shrink-0 transition-colors hover:bg-[#eef3f8] disabled:opacity-50"
                >
                  <mat-icon class="!text-[16px] !h-4 !w-4 text-[#1a73e8]">lock_clock</mat-icon>
                  <span>Test Concurrent Lock</span>
                </button>
              </div>

              @if (raceResult(); as race) {
                <div class="rounded-xl border border-[#dadce0] bg-[#f8fafd] p-3 text-xs">
                  <div class="flex items-center justify-between font-semibold text-[#1f1f1f]">
                    <span>Concurrent Race Verification ({{ race.shelterName }})</span>
                    <button
                      type="button"
                      (click)="raceResult.set(null)"
                      class="text-[#5f6368] hover:text-[#1f1f1f]"
                      aria-label="Dismiss race test result"
                    >
                      <mat-icon class="!text-[15px] !h-4 !w-4">close</mat-icon>
                    </button>
                  </div>
                  <p class="mt-1 text-[#444746] tabular-nums">
                    2 simultaneous requests for {{ race.requestedEach }} bed(s) when {{ race.initialRemainingBeds }} remained:
                  </p>
                  <div class="mt-2 space-y-1.5">
                    @for (attempt of race.attempts; track attempt.responder) {
                      <div class="flex items-start justify-between gap-2 border-t border-[#dadce0] pt-1.5">
                        <div>
                          <span class="font-medium text-[#1f1f1f]">{{ attempt.responder }}</span>
                          <p class="text-[#444746]">{{ attempt.detail }}</p>
                        </div>
                        <span
                          class="font-mono font-semibold whitespace-nowrap shrink-0"
                          [class]="attempt.outcome === 'COMMITTED' ? 'text-[#137333]' : 'text-[#c5221f]'"
                        >
                          HTTP {{ attempt.status }}
                        </span>
                      </div>
                    }
                  </div>
                </div>
              }
            </form>

            <!-- Recent Atomic Audit Log -->
            <div class="border-t border-[#dadce0] px-5 py-3">
              <div class="text-xs font-semibold text-[#444746]">Recent Atomic Capacity Ledger</div>
              <div class="mt-2 space-y-1.5">
                @for (entry of recentReservations(); track entry.id) {
                  <div class="flex items-center justify-between gap-2 text-xs text-[#444746]">
                    <div class="min-w-0 truncate">
                      <span class="font-mono font-semibold text-[#1f1f1f]">{{ entry.bedsDelta > 0 ? '+' + entry.bedsDelta : entry.bedsDelta }}</span>
                      <span class="mx-1" aria-hidden="true">&middot;</span>
                      <span>{{ entry.shelterName }}</span>
                      <span class="mx-1" aria-hidden="true">&middot;</span>
                      <span class="text-[#5f6368]">{{ entry.responderName }}</span>
                    </div>
                    <span class="font-mono text-[11px] text-[#5f6368] whitespace-nowrap shrink-0 tabular-nums">
                      v{{ entry.resultingVersion }}
                    </span>
                  </div>
                }
              </div>
            </div>
          } @else {
            <div class="flex flex-1 items-center justify-center p-8 text-sm text-[#5f6368]">
              Select a shelter on the map or directory below to manage live capacity and safeguards.
            </div>
          }
        </div>
      </section>

      <!-- Live Shelter Registry Table -->
      <section class="rounded-2xl border border-[#dadce0] bg-white">
        <div class="flex flex-wrap items-center justify-between gap-4 border-b border-[#dadce0] px-5 py-4">
          <div>
            <h2 class="text-sm font-semibold text-[#1f1f1f]">Municipal Emergency Shelter Registry</h2>
            <p class="text-xs text-[#444746]">
              Live capacity, child &amp; adolescent protection compliance, and geospatial coordinates
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <div class="relative">
              <mat-icon class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 !text-[16px] !h-4 !w-4 text-[#5f6368]">
                search
              </mat-icon>
              <input
                type="search"
                [value]="searchQuery()"
                (input)="onSearchInput($event)"
                placeholder="Search shelter or district..."
                class="w-56 rounded-full border border-[#dadce0] bg-[#f8fafd] py-1.5 pr-3 pl-8 text-xs text-[#1f1f1f] focus:bg-white"
              />
            </div>

            <div class="flex items-center gap-1 rounded-full bg-[#eef3f8] p-1">
              @for (opt of hazardFilters; track opt.value) {
                <button
                  type="button"
                  (click)="hazardFilter.set(opt.value)"
                  class="rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                  [class]="hazardFilter() === opt.value ? 'bg-white text-[#1f1f1f] shadow-xs' : 'text-[#444746] hover:text-[#1f1f1f]'"
                >
                  {{ opt.label }}
                </button>
              }
            </div>

            <button
              type="button"
              (click)="cfsFilterOnly.set(!cfsFilterOnly())"
              class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              [class]="
                cfsFilterOnly()
                  ? 'border-[#1a73e8] bg-[#d3e3fd] text-[#041e49]'
                  : 'border-[#dadce0] bg-white text-[#444746] hover:bg-[#eef3f8]'
              "
            >
              <mat-icon class="!text-[15px] !h-4 !w-4">child_care</mat-icon>
              <span>CFS + WASH</span>
            </button>

            <button
              type="button"
              (click)="showAddShelter.set(!showAddShelter())"
              class="inline-flex items-center gap-1.5 rounded-full border border-[#dadce0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1f1f1f] whitespace-nowrap shrink-0 transition-colors hover:bg-[#eef3f8]"
            >
              <mat-icon class="!text-[16px] !h-4 !w-4 text-[#1a73e8]">{{ showAddShelter() ? 'close' : 'add_location_alt' }}</mat-icon>
              <span>{{ showAddShelter() ? 'Close Form' : 'Register Shelter' }}</span>
            </button>
          </div>
        </div>

        @if (showAddShelter()) {
          <form
            [formGroup]="newShelterForm"
            (ngSubmit)="submitNewShelter()"
            class="border-b border-[#dadce0] bg-[#f8fafd] px-5 py-4"
          >
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <div class="lg:col-span-2">
                <label for="newShelterName" class="block text-xs font-medium text-[#1f1f1f]">Shelter Facility Name</label>
                <input
                  id="newShelterName"
                  type="text"
                  formControlName="name"
                  placeholder="e.g., Westside High School Gym"
                  class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 text-xs text-[#1f1f1f]"
                />
              </div>
              <div>
                <label for="newShelterDistrict" class="block text-xs font-medium text-[#1f1f1f]">District</label>
                <input
                  id="newShelterDistrict"
                  type="text"
                  formControlName="district"
                  placeholder="e.g., West Basin"
                  class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 text-xs text-[#1f1f1f]"
                />
              </div>
              <div class="lg:col-span-2">
                <label for="newShelterAddress" class="block text-xs font-medium text-[#1f1f1f]">Street Address</label>
                <input
                  id="newShelterAddress"
                  type="text"
                  formControlName="address"
                  placeholder="710 Summit Way"
                  class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 text-xs text-[#1f1f1f]"
                />
              </div>
              <div>
                <label for="newShelterBeds" class="block text-xs font-medium text-[#1f1f1f]">Total Beds</label>
                <input
                  id="newShelterBeds"
                  type="number"
                  min="10"
                  max="5000"
                  formControlName="totalBeds"
                  class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 font-mono text-xs text-[#1f1f1f]"
                />
              </div>
              <div>
                <label for="newShelterLat" class="block text-xs font-medium text-[#1f1f1f]">Latitude</label>
                <input
                  id="newShelterLat"
                  type="number"
                  step="0.0001"
                  formControlName="latitude"
                  class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 font-mono text-xs text-[#1f1f1f]"
                />
              </div>
              <div>
                <label for="newShelterLng" class="block text-xs font-medium text-[#1f1f1f]">Longitude</label>
                <input
                  id="newShelterLng"
                  type="number"
                  step="0.0001"
                  formControlName="longitude"
                  class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 font-mono text-xs text-[#1f1f1f]"
                />
              </div>
              <div class="lg:col-span-2">
                <label for="newShelterPhone" class="block text-xs font-medium text-[#1f1f1f]">Coordinator Phone</label>
                <input
                  id="newShelterPhone"
                  type="text"
                  formControlName="coordinatorPhone"
                  placeholder="+1 (555) 210-4999"
                  class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 text-xs text-[#1f1f1f]"
                />
              </div>
              <div class="flex flex-wrap items-end gap-3 lg:col-span-2">
                <label class="inline-flex items-center gap-1.5 text-xs text-[#1f1f1f]">
                  <input type="checkbox" formControlName="childFriendlySpace" class="rounded border-[#dadce0]" />
                  <span>CFS</span>
                </label>
                <label class="inline-flex items-center gap-1.5 text-xs text-[#1f1f1f]">
                  <input type="checkbox" formControlName="genderSafeWash" class="rounded border-[#dadce0]" />
                  <span>Safe WASH</span>
                </label>
                <label class="inline-flex items-center gap-1.5 text-xs text-[#1f1f1f]">
                  <input type="checkbox" formControlName="mhpssSupport" class="rounded border-[#dadce0]" />
                  <span>MHPSS</span>
                </label>
                <button
                  type="submit"
                  [disabled]="newShelterForm.invalid"
                  class="ml-auto inline-flex items-center gap-1 rounded-full bg-[#1a73e8] px-4 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 hover:bg-[#1557b0] disabled:opacity-50"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4">check</mat-icon>
                  <span>Save Shelter</span>
                </button>
              </div>
            </div>
          </form>
        }

        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-left text-xs">
            <thead>
              <tr class="border-b border-[#dadce0] bg-[#f8fafd] text-[#444746]">
                <th class="px-5 py-3 font-medium">Facility &amp; Sector</th>
                <th class="px-4 py-3 font-medium">Status</th>
                <th class="px-4 py-3 font-medium">UNICEF / G20 DRR Safeguards</th>
                <th class="px-4 py-3 font-medium text-right">Available / Minors</th>
                <th class="px-4 py-3 font-medium text-right">Coordinates</th>
                <th class="px-5 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#eef3f8]">
              @for (shelter of filteredShelters(); track shelter.id) {
                <tr
                  class="transition-colors hover:bg-[#f8fafd]"
                  [class.bg-[#eef3f8]/60]="activeShelter()?.id === shelter.id"
                >
                  <td class="px-5 py-3.5">
                    <div class="font-semibold text-[#1f1f1f]">{{ shelter.name }}</div>
                    <div class="mt-0.5 text-[#5f6368]">
                      <span>{{ shelter.district }}</span>
                      <span class="mx-1.5" aria-hidden="true">&middot;</span>
                      <span>{{ formatHazards(shelter.hazardsSupported) }}</span>
                    </div>
                  </td>
                  <td class="px-4 py-3.5">
                    <span class="font-semibold" [class]="statusTextClass(shelter.status)">
                      {{ statusLabel(shelter.status) }}
                    </span>
                    <div class="mt-0.5 font-mono text-[11px] text-[#5f6368]">v{{ shelter.version }}</div>
                  </td>
                  <td class="px-4 py-3.5 text-[#444746]">
                    <div class="font-medium text-[#1f1f1f] tabular-nums">
                      {{ safeguardScore(shelter) }}/6 verified
                    </div>
                    <div class="mt-0.5 text-[11px] text-[#5f6368]">
                      {{ summarizeSafeguards(shelter) }}
                    </div>
                  </td>
                  <td class="px-4 py-3.5 text-right font-mono tabular-nums">
                    <div class="font-semibold text-[#1f1f1f]">
                      {{ shelter.totalBeds - shelter.occupiedBeds }} free
                    </div>
                    <div class="text-[11px] text-[#5f6368]">
                      {{ shelter.occupiedBeds }}/{{ shelter.totalBeds }} · {{ shelter.childrenHoused }} minors
                    </div>
                  </td>
                  <td class="px-4 py-3.5 text-right font-mono text-[11px] text-[#5f6368] tabular-nums">
                    {{ shelter.latitude.toFixed(4) }}, {{ shelter.longitude.toFixed(4) }}
                  </td>
                  <td class="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      (click)="selectShelter(shelter.id)"
                      class="inline-flex items-center gap-1 rounded-full border border-[#dadce0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1a73e8] whitespace-nowrap shrink-0 transition-colors hover:bg-[#d3e3fd]/40"
                    >
                      <mat-icon class="!text-[15px] !h-4 !w-4">tune</mat-icon>
                      <span>Manage</span>
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="px-5 py-10 text-center text-sm text-[#5f6368]">
                    No shelters match your current search or safeguard filter.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class OperationsView {
  readonly hub = inject(ReliefHub);
  private readonly fb = inject(FormBuilder);

  readonly navigateToSos = output<string>();

  readonly selectedShelterId = signal<string | null>(null);
  readonly searchQuery = signal<string>('');
  readonly hazardFilter = signal<'ALL' | HazardType>('ALL');
  readonly cfsFilterOnly = signal<boolean>(false);
  readonly bookingMode = signal<'CHECK_IN' | 'RELEASE'>('CHECK_IN');
  readonly submittingBooking = signal<boolean>(false);
  readonly runningRace = signal<boolean>(false);
  readonly showAddShelter = signal<boolean>(false);
  readonly raceResult = signal<RaceSimulationResult | null>(null);

  readonly hazardFilters: readonly { label: string; value: 'ALL' | HazardType }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'Flood', value: 'FLOOD' },
    { label: 'Landslide', value: 'LANDSLIDE' },
    { label: 'Earthquake', value: 'EARTHQUAKE' },
    { label: 'Heatwave', value: 'HEATWAVE' },
  ];

  readonly safeguardItems: readonly SafeguardItem[] = [
    {
      key: 'childFriendlySpace',
      label: 'Child-Friendly Space',
      detail: 'Supervised safe play, routine, and learning space for minors',
    },
    {
      key: 'genderSafeWash',
      label: 'Gender-Safe WASH',
      detail: 'Segregated, well-lit, lockable restrooms and menstrual hygiene privacy',
    },
    {
      key: 'mhpssSupport',
      label: 'MHPSS Psychosocial',
      detail: 'On-site mental health and psychosocial first-aid specialists',
    },
    {
      key: 'disabilityInclusive',
      label: 'Disability Inclusive',
      detail: 'Accessible ramps, restrooms, and inclusive early-warning formats',
    },
    {
      key: 'familyUnityZones',
      label: 'Family Unity Zones',
      detail: 'Preserves household grouping to prevent family separation',
    },
    {
      key: 'schoolContinuityKit',
      label: 'Learning Continuity',
      detail: 'School-in-a-box kits and quiet study area for displaced students',
    },
  ];

  readonly bookingForm = this.fb.nonNullable.group({
    beds: [2, [Validators.required, Validators.min(1), Validators.max(50)]],
    children: [1, [Validators.required, Validators.min(0), Validators.max(50)]],
    responderName: ['Unit 4B Intake Coordinator', [Validators.required, Validators.minLength(2)]],
    partyReference: ['Family Intake #504 (CFS)', [Validators.required, Validators.minLength(2)]],
  });

  readonly newShelterForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    district: ['', [Validators.required, Validators.minLength(2)]],
    address: ['', [Validators.required, Validators.minLength(4)]],
    totalBeds: [150, [Validators.required, Validators.min(10), Validators.max(5000)]],
    latitude: [37.7812, [Validators.required]],
    longitude: [-122.241, [Validators.required]],
    coordinatorPhone: ['+1 (555) 210-4999', [Validators.required]],
    childFriendlySpace: [true],
    genderSafeWash: [true],
    mhpssSupport: [true],
  });

  readonly activeShelter = computed<Shelter | null>(() => {
    const list = this.hub.shelters();
    if (!list.length) return null;
    const chosenId = this.selectedShelterId();
    return list.find((s) => s.id === chosenId) ?? list[1] ?? list[0];
  });

  readonly occupancyPct = computed(() => {
    const total = this.hub.totalBeds();
    if (!total) return 0;
    return Math.round((this.hub.totalOccupiedBeds() / total) * 100);
  });

  readonly filteredShelters = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const hazard = this.hazardFilter();
    const cfsOnly = this.cfsFilterOnly();
    return this.hub.shelters().filter((s) => {
      const matchesHazard = hazard === 'ALL' || s.hazardsSupported.includes(hazard);
      const matchesCfs = !cfsOnly || (s.safeguards.childFriendlySpace && s.safeguards.genderSafeWash);
      const matchesQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.district.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q);
      return matchesHazard && matchesCfs && matchesQuery;
    });
  });

  readonly recentReservations = computed(() => this.hub.reservations().slice(0, 4));

  selectShelter(id: string): void {
    this.selectedShelterId.set(id);
    this.raceResult.set(null);
  }

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchQuery.set(target.value);
  }

  onMapSosClick(ticket: SosTicket): void {
    this.navigateToSos.emit(ticket.id);
  }

  async toggleSafeguard(shelter: Shelter, key: keyof ShelterSafeguards): Promise<void> {
    await this.hub.updateSafeguards(shelter.id, {
      [key]: !shelter.safeguards[key],
    });
  }

  async submitReservation(): Promise<void> {
    const shelter = this.activeShelter();
    if (!shelter || this.bookingForm.invalid) return;
    this.submittingBooking.set(true);
    const { beds, children, responderName, partyReference } = this.bookingForm.getRawValue();
    const sign = this.bookingMode() === 'CHECK_IN' ? 1 : -1;
    await this.hub.reserveBeds({
      shelterId: shelter.id,
      bedsDelta: beds * sign,
      childrenDelta: Math.min(beds, children) * sign,
      responderName,
      partyReference,
    });
    this.submittingBooking.set(false);
  }

  async runRaceTest(shelterId: string): Promise<void> {
    this.runningRace.set(true);
    const result = await this.hub.simulateRace(shelterId);
    if (result) {
      this.raceResult.set(result);
    }
    this.runningRace.set(false);
  }

  async submitNewShelter(): Promise<void> {
    if (this.newShelterForm.invalid) return;
    const val = this.newShelterForm.getRawValue();
    const ok = await this.hub.createShelter({
      name: val.name,
      district: val.district,
      address: val.address,
      totalBeds: val.totalBeds,
      latitude: val.latitude,
      longitude: val.longitude,
      coordinatorPhone: val.coordinatorPhone,
      hazardsSupported: ['FLOOD', 'LANDSLIDE', 'EARTHQUAKE', 'HEATWAVE'],
      adaAccessible: true,
      medicalStation: true,
      backupPower: true,
      safeguards: {
        childFriendlySpace: val.childFriendlySpace,
        genderSafeWash: val.genderSafeWash,
        mhpssSupport: val.mhpssSupport,
        disabilityInclusive: true,
        familyUnityZones: true,
        schoolContinuityKit: val.childFriendlySpace,
      },
    });
    if (ok) {
      this.showAddShelter.set(false);
      this.newShelterForm.reset({
        name: '',
        district: '',
        address: '',
        totalBeds: 150,
        latitude: 37.7812,
        longitude: -122.241,
        coordinatorPhone: '+1 (555) 210-4999',
        childFriendlySpace: true,
        genderSafeWash: true,
        mhpssSupport: true,
      });
    }
  }

  safeguardScore(shelter: Shelter): number {
    const s = shelter.safeguards;
    return [
      s.childFriendlySpace,
      s.mhpssSupport,
      s.genderSafeWash,
      s.disabilityInclusive,
      s.familyUnityZones,
      s.schoolContinuityKit,
    ].filter(Boolean).length;
  }

  summarizeSafeguards(shelter: Shelter): string {
    const active: string[] = [];
    if (shelter.safeguards.childFriendlySpace) active.push('CFS');
    if (shelter.safeguards.genderSafeWash) active.push('Safe WASH');
    if (shelter.safeguards.mhpssSupport) active.push('MHPSS');
    if (shelter.safeguards.disabilityInclusive) active.push('Inclusive');
    return active.length ? active.join(' · ') : 'Basic shelter only';
  }

  shelterRatio(shelter: Shelter): number {
    return Math.min(100, Math.round((shelter.occupiedBeds / shelter.totalBeds) * 100));
  }

  statusLabel(status: Shelter['status']): string {
    switch (status) {
      case 'OPEN':
        return 'Open';
      case 'NEAR_CAPACITY':
        return 'Near Capacity';
      case 'FULL':
        return 'Full';
      case 'STANDBY':
        return 'Standby';
    }
  }

  statusTextClass(status: Shelter['status']): string {
    switch (status) {
      case 'OPEN':
        return 'text-[#137333]';
      case 'NEAR_CAPACITY':
        return 'text-[#b06000]';
      case 'FULL':
        return 'text-[#c5221f]';
      case 'STANDBY':
        return 'text-[#5f6368]';
    }
  }

  barClass(status: Shelter['status']): string {
    switch (status) {
      case 'OPEN':
        return 'bg-[#137333]';
      case 'NEAR_CAPACITY':
        return 'bg-[#b06000]';
      case 'FULL':
        return 'bg-[#c5221f]';
      case 'STANDBY':
        return 'bg-[#9aa0a6]';
    }
  }

  formatHazards(hazards: HazardType[]): string {
    return hazards
      .slice(0, 3)
      .map((h) => h.charAt(0) + h.slice(1).toLowerCase())
      .join(' · ');
  }
}
