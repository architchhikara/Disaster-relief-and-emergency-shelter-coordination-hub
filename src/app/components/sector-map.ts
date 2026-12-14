import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { HazardType, Shelter, SosTicket, SupplyItem } from '../models/relief.models';

@Component({
  selector: 'app-sector-map',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex h-full flex-col rounded-2xl border border-[#dadce0] bg-white">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#dadce0] px-5 py-3.5">
        <div>
          <h2 class="text-sm font-semibold text-[#1f1f1f]">
            Geospatial Early Warnings &amp; Shelter Map
          </h2>
          <p class="text-xs text-[#444746]">
            Multi-hazard early warnings (MHEWS) and UNICEF / G20 DRR child-safe shelter pins
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="flex items-center gap-1 rounded-full bg-[#eef3f8] p-1">
            <button
              type="button"
              (click)="hazardOverlay.set('ALL')"
              class="rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              [class]="hazardOverlay() === 'ALL' ? 'bg-white text-[#1f1f1f] shadow-xs' : 'text-[#444746] hover:text-[#1f1f1f]'"
            >
              All Zones
            </button>
            <button
              type="button"
              (click)="hazardOverlay.set('FLOOD')"
              class="rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              [class]="hazardOverlay() === 'FLOOD' ? 'bg-white text-[#1f1f1f] shadow-xs' : 'text-[#444746] hover:text-[#1f1f1f]'"
            >
              Flood
            </button>
            <button
              type="button"
              (click)="hazardOverlay.set('LANDSLIDE')"
              class="rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              [class]="hazardOverlay() === 'LANDSLIDE' ? 'bg-white text-[#1f1f1f] shadow-xs' : 'text-[#444746] hover:text-[#1f1f1f]'"
            >
              Landslide
            </button>
            <button
              type="button"
              (click)="hazardOverlay.set('HEATWAVE')"
              class="rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              [class]="hazardOverlay() === 'HEATWAVE' ? 'bg-white text-[#1f1f1f] shadow-xs' : 'text-[#444746] hover:text-[#1f1f1f]'"
            >
              Heat
            </button>
          </div>

          <button
            type="button"
            (click)="childSafeOnly.set(!childSafeOnly())"
            class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
            [class]="
              childSafeOnly()
                ? 'border-[#1a73e8] bg-[#d3e3fd] text-[#041e49]'
                : 'border-[#dadce0] bg-white text-[#444746] hover:bg-[#eef3f8]'
            "
          >
            <mat-icon class="!text-[15px] !h-4 !w-4">child_care</mat-icon>
            <span>Child-Safe Only</span>
          </button>

          <button
            type="button"
            (click)="downloadOfflineSvg()"
            class="inline-flex items-center gap-1.5 rounded-full border border-[#dadce0] bg-white px-3 py-1.5 text-xs font-medium text-[#1f1f1f] whitespace-nowrap shrink-0 transition-colors hover:bg-[#eef3f8]"
          >
            <mat-icon class="!text-[15px] !h-4 !w-4 text-[#1a73e8]">download</mat-icon>
            <span>Offline SVG</span>
          </button>
        </div>
      </div>

      <!-- Interactive Coordinate Vector Map -->
      <div class="relative flex-1 min-h-[340px] bg-[#f8fafd] p-3">
        <svg
          viewBox="0 0 1000 560"
          class="h-full w-full rounded-xl border border-[#dadce0] bg-[#f4f7fb]"
          role="img"
          aria-label="Interactive regional shelter, child-friendly space, and early warning coordinate map"
        >
          <defs>
            <pattern id="gridPattern" width="50" height="50" patternUnits="userSpaceOnUse">
              <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#cbd5e1" stroke-opacity="0.45" stroke-width="1" />
            </pattern>
            <pattern id="floodHatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="12" stroke="#1a73e8" stroke-width="2" stroke-opacity="0.28" />
            </pattern>
            <pattern id="landslideHatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="10" stroke="#b06000" stroke-width="1.5" stroke-opacity="0.32" />
            </pattern>
          </defs>

          <rect width="1000" height="560" fill="url(#gridPattern)" />

          <!-- Topographic Uplands Contour -->
          <path
            d="M 140 80 Q 320 40 490 120 T 860 110 L 940 240 Q 740 280 510 250 T 120 260 Z"
            fill="#e6f4ea"
            fill-opacity="0.55"
            stroke="#9aa0a6"
            stroke-width="1"
            stroke-dasharray="4 4"
          />

          <!-- Landslide Hillside Advisory Zone -->
          @if (hazardOverlay() === 'ALL' || hazardOverlay() === 'LANDSLIDE') {
            <path
              d="M 650 320 Q 740 275 870 305 L 920 385 Q 780 410 660 390 Z"
              fill="url(#landslideHatch)"
              stroke="#b06000"
              stroke-opacity="0.55"
              stroke-width="1.5"
            />
            <text x="676" y="340" fill="#8f4c00" font-size="10.5" font-family="IBM Plex Mono, monospace" font-weight="600">
              LANDSLIDE SLOPE WATCH
            </text>
          }

          <!-- River / Coastal Flood Corridor -->
          <path
            d="M 0 430 C 160 400, 260 465, 420 430 C 580 395, 740 470, 1000 410 L 1000 560 L 0 560 Z"
            fill="#d3e3fd"
            fill-opacity="0.7"
          />
          @if (hazardOverlay() === 'ALL' || hazardOverlay() === 'FLOOD') {
            <path
              d="M 0 385 C 180 355, 290 420, 440 385 C 610 345, 770 420, 1000 365 L 1000 560 L 0 560 Z"
              fill="url(#floodHatch)"
              stroke="#1a73e8"
              stroke-opacity="0.5"
              stroke-width="1.5"
            />
            <text x="24" y="534" fill="#174ea6" font-size="11" font-family="IBM Plex Mono, monospace" font-weight="600">
              FLOOD EARLY WARNING CORRIDOR · ELEV &lt; 12M
            </text>
          }

          <!-- Heatwave Advisory Zone -->
          @if (hazardOverlay() === 'ALL' || hazardOverlay() === 'HEATWAVE') {
            <ellipse
              cx="560"
              cy="415"
              rx="165"
              ry="82"
              fill="#fbbc04"
              fill-opacity="0.13"
              stroke="#b06000"
              stroke-opacity="0.45"
              stroke-dasharray="5 4"
              stroke-width="1.5"
            />
            <text x="475" y="476" fill="#8f4c00" font-size="10.5" font-family="IBM Plex Mono, monospace" font-weight="600">
              EXTREME HEAT SECTOR (104°F)
            </text>
          }

          <!-- Primary Evacuation Arterials -->
          <g stroke="#5f6368" stroke-opacity="0.5" stroke-width="2.5" fill="none">
            <path d="M 80 150 L 490 258 L 840 180" />
            <path d="M 220 370 L 490 258 L 540 415" />
            <path d="M 280 146 L 220 370" />
            <path d="M 720 180 L 810 358" />
          </g>

          <!-- Sector Labels -->
          <g fill="#444746" font-size="11" font-family="IBM Plex Mono, monospace">
            <text x="150" y="64">NORTHRIDGE UPLANDS · 37.80°N</text>
            <text x="670" y="64">EAST BASIN · 122.21°W</text>
            <text x="45" y="340">HARBOR HEIGHTS</text>
            <text x="740" y="290">RIVERBEND EAST</text>
          </g>

          <!-- Supply Distribution Points -->
          @if (showSupplies()) {
            @for (sup of supplies(); track sup.id) {
              <g [attr.transform]="'translate(' + (sup.mapX * 10) + ',' + (sup.mapY * 5.6) + ')'">
                <polygon
                  points="0,-7 7,0 0,7 -7,0"
                  fill="#1a73e8"
                  fill-opacity="0.2"
                  stroke="#1a73e8"
                  stroke-width="1.5"
                />
              </g>
            }
          }

          <!-- Pending SOS Incident Markers -->
          @if (showSos()) {
            @for (ticket of activeSos(); track ticket.id) {
              <g
                class="cursor-pointer"
                [attr.transform]="'translate(' + (ticket.mapX * 10) + ',' + (ticket.mapY * 5.6) + ')'"
                (click)="sosSelected.emit(ticket)"
              >
                <polygon
                  points="0,-11 10,8 -10,8"
                  [attr.fill]="ticket.severity === 'CRITICAL' ? '#c5221f' : '#b06000'"
                  stroke="#ffffff"
                  stroke-width="2"
                />
                <text
                  x="13"
                  y="4"
                  font-size="10.5"
                  font-family="IBM Plex Mono, monospace"
                  font-weight="600"
                  [attr.fill]="ticket.severity === 'CRITICAL' ? '#a50e0e' : '#8f4c00'"
                >
                  {{ ticket.ticketCode }}{{ ticket.unaccompaniedMinor ? ' · MINOR' : '' }}
                </text>
              </g>
            }
          }

          <!-- Shelter Markers -->
          @for (shelter of visibleShelters(); track shelter.id) {
            <g
              class="cursor-pointer"
              [attr.transform]="'translate(' + (shelter.mapX * 10) + ',' + (shelter.mapY * 5.6) + ')'"
              (click)="shelterSelected.emit(shelter.id)"
            >
              @if (selectedShelterId() === shelter.id) {
                <circle r="22" fill="none" stroke="#1a73e8" stroke-width="2.5" stroke-dasharray="4 3" />
              }
              @if (shelter.safeguards.childFriendlySpace && shelter.safeguards.genderSafeWash) {
                <circle r="18" fill="none" stroke="#1a73e8" stroke-opacity="0.55" stroke-width="1.5" />
              }
              <circle
                r="14"
                [attr.fill]="markerFill(shelter)"
                stroke="#ffffff"
                stroke-width="2.5"
              />
              <text
                y="4"
                text-anchor="middle"
                fill="#ffffff"
                font-size="10.5"
                font-family="IBM Plex Mono, monospace"
                font-weight="600"
              >
                {{ shelter.totalBeds - shelter.occupiedBeds }}
              </text>
              <rect
                x="-66"
                y="19"
                width="132"
                height="18"
                rx="6"
                fill="#ffffff"
                fill-opacity="0.94"
                stroke="#dadce0"
                stroke-width="1"
              />
              <text
                y="31"
                text-anchor="middle"
                fill="#1f1f1f"
                font-size="10"
                font-family="Public Sans, sans-serif"
                font-weight="600"
              >
                {{ shortName(shelter.name) }}
              </text>
            </g>
          }
        </svg>
      </div>

      <!-- Map Legend & Layer Toggles -->
      <div class="flex flex-wrap items-center justify-between gap-4 border-t border-[#dadce0] px-5 py-3 text-xs text-[#444746]">
        <div class="flex flex-wrap items-center gap-4">
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-full bg-[#137333]"></span>
            <span>Open (free beds)</span>
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-full bg-[#b06000]"></span>
            <span>Near Capacity</span>
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-full bg-[#c5221f]"></span>
            <span>Full</span>
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-3 w-3 rounded-full border-2 border-[#1a73e8]"></span>
            <span>CFS + Gender-Safe WASH</span>
          </span>
        </div>

        <div class="flex items-center gap-3">
          <button
            type="button"
            (click)="showSos.set(!showSos())"
            class="inline-flex items-center gap-1 font-medium transition-colors"
            [class]="showSos() ? 'text-[#1f1f1f]' : 'text-[#9aa0a6]'"
          >
            <mat-icon class="!text-[15px] !h-4 !w-4">warning</mat-icon>
            <span>SOS ({{ activeSos().length }})</span>
          </button>
          <span class="text-[#dadce0]" aria-hidden="true">/</span>
          <button
            type="button"
            (click)="showSupplies.set(!showSupplies())"
            class="inline-flex items-center gap-1 font-medium transition-colors"
            [class]="showSupplies() ? 'text-[#1f1f1f]' : 'text-[#9aa0a6]'"
          >
            <mat-icon class="!text-[15px] !h-4 !w-4">inventory_2</mat-icon>
            <span>WASH &amp; Supply Hubs</span>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class SectorMap {
  readonly shelters = input.required<Shelter[]>();
  readonly sosTickets = input.required<SosTicket[]>();
  readonly supplies = input.required<SupplyItem[]>();
  readonly selectedShelterId = input<string | null>(null);

  readonly shelterSelected = output<string>();
  readonly sosSelected = output<SosTicket>();

  readonly hazardOverlay = signal<'ALL' | HazardType>('ALL');
  readonly childSafeOnly = signal<boolean>(false);
  readonly showSos = signal<boolean>(true);
  readonly showSupplies = signal<boolean>(true);

  readonly visibleShelters = computed(() => {
    const list = this.shelters();
    if (!this.childSafeOnly()) return list;
    return list.filter((s) => s.safeguards.childFriendlySpace && s.safeguards.genderSafeWash);
  });

  readonly activeSos = computed(() =>
    this.sosTickets().filter((t) => t.status !== 'RESOLVED'),
  );

  markerFill(shelter: Shelter): string {
    if (shelter.status === 'FULL') return '#c5221f';
    if (shelter.status === 'NEAR_CAPACITY') return '#b06000';
    return '#137333';
  }

  shortName(name: string): string {
    return name.length > 21 ? `${name.slice(0, 20)}…` : name;
  }

  downloadOfflineSvg(): void {
    const sheltersMarkup = this.visibleShelters()
      .map((s) => {
        const free = s.totalBeds - s.occupiedBeds;
        const ccdrr = s.safeguards.childFriendlySpace ? 'CFS+WASH' : 'Standard';
        return `<g transform="translate(${s.mapX * 10},${s.mapY * 5.6})">
          <circle r="14" fill="${this.markerFill(s)}" stroke="#fff" stroke-width="2"/>
          <text y="4" text-anchor="middle" fill="#fff" font-size="11" font-family="monospace">${free}</text>
          <text y="28" text-anchor="middle" fill="#1f1f1f" font-size="10" font-family="sans-serif">${s.name} [${ccdrr}] (${s.latitude.toFixed(3)}, ${s.longitude.toFixed(3)})</text>
        </g>`;
      })
      .join('\n');

    const svgDoc = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 560" width="1000" height="560">
  <rect width="1000" height="560" fill="#f8fafd"/>
  <text x="24" y="34" font-family="sans-serif" font-size="15" font-weight="bold" fill="#1f1f1f">HavenGrid Offline Evacuation &amp; Child-Safe Shelter Map — ${new Date().toISOString()}</text>
  <path d="M 0 430 C 160 400, 260 465, 420 430 C 580 395, 740 470, 1000 410 L 1000 560 L 0 560 Z" fill="#d3e3fd"/>
  ${sheltersMarkup}
</svg>`;

    const blob = new Blob([svgDoc], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'havengrid-child-safe-evacuation-map.svg';
    a.click();
    URL.revokeObjectURL(url);
  }
}
