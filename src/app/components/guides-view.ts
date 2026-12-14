import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  GUIDE_LANGUAGES,
  SURVIVAL_GUIDES,
  type GuideLanguage,
  type SurvivalGuide,
} from '../data/survival-guides';
import { ReliefHub } from '../services/relief-hub';

@Component({
  selector: 'app-guides-view',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Cloud Storage & Low-Bandwidth Control Strip -->
      <section class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#dadce0] bg-white px-5 py-4">
        <div>
          <h2 class="text-base font-semibold text-[#1f1f1f]">
            Offline Survival &amp; Child-Centered Shelter Guides
          </h2>
          <p class="mt-0.5 text-xs text-[#444746]">
            Offline-ready evacuation &amp; shelter guides in Portuguese, English, Spanish, French &amp; Hindi
            <span class="mx-1.5" aria-hidden="true">&middot;</span>
            <span class="font-mono text-[#1f1f1f] tabular-nums">
              Estimated download: {{ totalBundleKb() }} KB
            </span>
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <div class="flex items-center gap-1 rounded-full bg-[#eef3f8] p-1">
            @for (lang of languages; track lang.code) {
              <button
                type="button"
                (click)="language.set(lang.code)"
                class="rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                [class]="language() === lang.code ? 'bg-white text-[#1f1f1f] shadow-xs' : 'text-[#444746] hover:text-[#1f1f1f]'"
              >
                {{ lang.label }}
              </button>
            }
          </div>

          <button
            type="button"
            (click)="hub.toggleLowBandwidth()"
            class="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
            [class]="
              hub.lowBandwidthMode()
                ? 'border-[#1a73e8] bg-[#d3e3fd] text-[#041e49]'
                : 'border-[#dadce0] bg-white text-[#1f1f1f] hover:bg-[#eef3f8]'
            "
          >
            <mat-icon class="!text-[16px] !h-4 !w-4 text-[#1a73e8]">network_check</mat-icon>
            <span>{{ hub.lowBandwidthMode() ? 'Low-Bandwidth Active' : 'Low-Bandwidth Mode' }}</span>
          </button>

          <button
            type="button"
            (click)="hub.saveOfflinePack()"
            class="inline-flex items-center gap-1.5 rounded-full bg-[#1a73e8] px-4 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#1557b0]"
          >
            <mat-icon class="!text-[16px] !h-4 !w-4">offline_pin</mat-icon>
            <span>Cache Offline Pack</span>
          </button>
        </div>
      </section>

      <!-- 4 Multilingual Guides Grid (2x2 on Desktop) -->
      <section class="grid grid-cols-1 gap-6 lg:grid-cols-2">
        @for (guide of guides; track guide.id) {
          @let copy = guide.translations[language()];
          <article class="flex flex-col overflow-hidden rounded-2xl border border-[#dadce0] bg-white">
            @if (!hub.lowBandwidthMode()) {
              @if (guide.imageUrl && !failedImages()[guide.id]) {
                <div class="relative aspect-[16/9] w-full overflow-hidden border-b border-[#dadce0] bg-[#f8fafd]">
                  <img
                    [src]="guide.imageUrl"
                    [alt]="guide.imageAlt"
                    referrerpolicy="no-referrer"
                    (error)="markImageFailed(guide.id)"
                    class="h-full w-full object-cover"
                  />
                </div>
              } @else {
                <!-- Custom Architectural Schematic Card for UNICEF / G20 DRR Child-Centered Shelter Guide -->
                <div class="flex aspect-[16/9] w-full flex-col justify-between border-b border-[#dadce0] bg-[#eef3f8] p-6">
                  <div class="flex items-center justify-between text-xs text-[#041e49]">
                    <span class="font-semibold">UNICEF Brazil · G20 DRR Working Group (GTRRD)</span>
                    <span class="font-mono text-[11px] text-[#1a73e8]">CCDRR Standard</span>
                  </div>
                  <svg
                    viewBox="0 0 640 180"
                    class="my-2 h-32 w-full"
                    role="img"
                    aria-label="Child-centered emergency shelter zoning diagram showing Child-Friendly Space, Family Unity Zone, Gender-Safe WASH, and MHPSS Triage"
                  >
                    <rect x="8" y="16" width="146" height="148" rx="12" fill="#ffffff" stroke="#1a73e8" stroke-width="1.5" />
                    <text x="81" y="72" text-anchor="middle" fill="#041e49" font-size="12" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">Child-Friendly</text>
                    <text x="81" y="90" text-anchor="middle" fill="#041e49" font-size="12" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">Space (CFS)</text>
                    <text x="81" y="114" text-anchor="middle" fill="#444746" font-size="10" font-family="Public Sans, sans-serif">Play · Learning</text>

                    <rect x="168" y="16" width="146" height="148" rx="12" fill="#ffffff" stroke="#137333" stroke-width="1.5" />
                    <text x="241" y="72" text-anchor="middle" fill="#0d652d" font-size="12" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">Family Unity</text>
                    <text x="241" y="90" text-anchor="middle" fill="#0d652d" font-size="12" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">Accommodations</text>
                    <text x="241" y="114" text-anchor="middle" fill="#444746" font-size="10" font-family="Public Sans, sans-serif">Zero Separation</text>

                    <rect x="328" y="16" width="146" height="148" rx="12" fill="#ffffff" stroke="#1a73e8" stroke-width="1.5" />
                    <text x="401" y="72" text-anchor="middle" fill="#041e49" font-size="12" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">Gender-Safe</text>
                    <text x="401" y="90" text-anchor="middle" fill="#041e49" font-size="12" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">WASH &amp; Privacy</text>
                    <text x="401" y="114" text-anchor="middle" fill="#444746" font-size="10" font-family="Public Sans, sans-serif">Lit · Lockable · Hygiene</text>

                    <rect x="488" y="16" width="144" height="148" rx="12" fill="#ffffff" stroke="#b06000" stroke-width="1.5" />
                    <text x="560" y="72" text-anchor="middle" fill="#8f4c00" font-size="12" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">MHPSS &amp;</text>
                    <text x="560" y="90" text-anchor="middle" fill="#8f4c00" font-size="12" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">Accessibility</text>
                    <text x="560" y="114" text-anchor="middle" fill="#444746" font-size="10" font-family="Public Sans, sans-serif">Counseling · Ramps</text>
                  </svg>
                  <div class="flex items-center justify-between text-[11px] text-[#444746]">
                    <span>4 Core Protective Shelter Zones</span>
                    <span class="font-mono">Offline SVG · 6 KB</span>
                  </div>
                </div>
              }
            } @else {
              <div class="flex items-center justify-between border-b border-[#dadce0] bg-[#f8fafd] px-5 py-3 text-xs">
                <span class="font-semibold text-[#1a73e8]">2G Text-Only Mode</span>
                <span class="font-mono text-[#5f6368] tabular-nums">{{ guide.lowBandwidthKb }} KB gzipped</span>
              </div>
            }

            <div class="flex flex-1 flex-col p-5">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5f6368]">
                <div>
                  <span>{{ formatHazard(guide.hazard) }}</span>
                  <span class="mx-1.5" aria-hidden="true">&middot;</span>
                  <span class="font-mono tabular-nums">
                    {{ hub.lowBandwidthMode() ? guide.lowBandwidthKb : guide.standardKb }} KB
                  </span>
                </div>
                @if (guide.sourceUrl) {
                  <a
                    [href]="guide.sourceUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-1 font-medium text-[#1a73e8] hover:underline"
                  >
                    <span>{{ guide.sourceLabel }}</span>
                    <mat-icon class="!text-[14px] !h-3.5 !w-3.5">open_in_new</mat-icon>
                  </a>
                }
              </div>

              <h3 class="mt-1.5 text-base font-semibold text-[#1f1f1f]">{{ copy.title }}</h3>
              <p class="mt-1 text-xs leading-relaxed text-[#444746]">{{ copy.summary }}</p>

              <ol class="mt-4 space-y-2 text-xs text-[#1f1f1f]">
                @for (step of copy.steps; track step; let idx = $index) {
                  <li class="flex gap-2.5">
                    <span class="font-mono text-[11px] font-semibold text-[#1a73e8] tabular-nums">
                      0{{ idx + 1 }}.
                    </span>
                    <span class="leading-relaxed">{{ step }}</span>
                  </li>
                }
              </ol>

              <div class="mt-4 rounded-xl border border-[#fde293] bg-[#fef7e0] px-3.5 py-2.5 text-xs text-[#8f4c00]">
                <span class="font-semibold">Protection Alert:</span> {{ copy.criticalWarning }}
              </div>

              <div class="mt-5 flex items-center justify-between border-t border-[#eef3f8] pt-3.5">
                <span class="text-[11px] text-[#5f6368]">
                  Offline-cacheable HTML card
                </span>
                <button
                  type="button"
                  (click)="downloadOfflineHtml(guide)"
                  class="inline-flex items-center gap-1 rounded-full border border-[#dadce0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1a73e8] whitespace-nowrap shrink-0 transition-colors hover:bg-[#eef3f8]"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4">download</mat-icon>
                  <span>Download HTML</span>
                </button>
              </div>
            </div>
          </article>
        }
      </section>
    </div>
  `,
})
export class GuidesView {
  readonly hub = inject(ReliefHub);

  readonly languages = GUIDE_LANGUAGES;
  readonly guides = SURVIVAL_GUIDES;
  readonly language = signal<GuideLanguage>('en');
  readonly failedImages = signal<Record<string, boolean>>({});

  readonly totalBundleKb = computed(() =>
    this.guides.reduce(
      (sum, g) => sum + (this.hub.lowBandwidthMode() ? g.lowBandwidthKb : g.standardKb),
      0,
    ),
  );

  markImageFailed(id: string): void {
    this.failedImages.update((prev) => ({ ...prev, [id]: true }));
  }

  formatHazard(hazard: string): string {
    if (hazard === 'CHILD_SHELTER') return 'Child-Centered Shelter Protocol';
    return hazard.charAt(0) + hazard.slice(1).toLowerCase();
  }

  downloadOfflineHtml(guide: SurvivalGuide): void {
    const lang = this.language();
    const copy = guide.translations[lang];
    const items = copy.steps.map((s) => `<li>${s}</li>`).join('');
    const sourceRow = guide.sourceUrl
      ? `<p style="font-size:12px;color:#1a73e8">Source: ${guide.sourceUrl}</p>`
      : '';
    const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${copy.title} — HavenGrid Offline Guide</title>
<style>body{font-family:system-ui,sans-serif;max-width:680px;margin:24px auto;padding:0 16px;color:#1f1f1f;line-height:1.55}h1{font-size:22px}ol{padding-left:20px}li{margin:8px 0}.warn{background:#fef7e0;border:1px solid #fde293;padding:12px;border-radius:10px;margin-top:16px;color:#8f4c00}</style>
</head>
<body>
<p style="font-size:12px;color:#5f6368">HavenGrid Offline Survival Card · Cached ${new Date().toISOString()}</p>
<h1>${copy.title}</h1>
<p>${copy.summary}</p>
<ol>${items}</ol>
<div class="warn"><strong>Protection Alert:</strong> ${copy.criticalWarning}</div>
${sourceRow}
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${guide.id}-${lang}-offline.html`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
