import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import type { SupplyCategory } from '../models/relief.models';
import { ReliefHub, UNICEF_G20_DRR_GUIDE_URL } from '../services/relief-hub';

@Component({
  selector: 'app-supplies-helplines-view',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- WASH, Nutrition, Child Protection & Emergency Supply Inventory -->
      <section class="rounded-2xl border border-[#dadce0] bg-white">
        <div class="flex flex-wrap items-center justify-between gap-4 border-b border-[#dadce0] px-5 py-4">
          <div>
            <h2 class="text-base font-semibold text-[#1f1f1f]">
              WASH, Nutrition, Child-Friendly Space &amp; Medical Supplies
            </h2>
            <p class="text-xs text-[#444746]">
              Includes adolescent girls dignity kits, infant nutrition, and school-in-a-box stock per UNICEF / G20 DRR standards
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-1 rounded-full bg-[#eef3f8] p-1">
            @for (cat of categories; track cat.value) {
              <button
                type="button"
                (click)="categoryFilter.set(cat.value)"
                class="rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                [class]="categoryFilter() === cat.value ? 'bg-white text-[#1f1f1f] shadow-xs' : 'text-[#444746] hover:text-[#1f1f1f]'"
              >
                {{ cat.label }}
              </button>
            }
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-left text-xs">
            <thead>
              <tr class="border-b border-[#dadce0] bg-[#f8fafd] text-[#444746]">
                <th class="px-5 py-3 font-medium">Item &amp; Distribution Hub</th>
                <th class="px-4 py-3 font-medium">Stock Status</th>
                <th class="px-4 py-3 font-medium text-right">On Hand</th>
                <th class="px-4 py-3 font-medium text-right">Reorder Threshold</th>
                <th class="px-5 py-3 font-medium text-right">Dispatch / Restock</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#eef3f8]">
              @for (item of filteredSupplies(); track item.id) {
                <tr class="hover:bg-[#f8fafd]">
                  <td class="px-5 py-3.5">
                    <div class="font-semibold text-[#1f1f1f]">{{ item.itemName }}</div>
                    <div class="mt-0.5 text-[#5f6368]">
                      <span>{{ item.hubName }}</span>
                      <span class="mx-1.5" aria-hidden="true">&middot;</span>
                      <span>{{ item.district }}</span>
                      <span class="mx-1.5" aria-hidden="true">&middot;</span>
                      <span class="font-mono tabular-nums">{{ item.latitude.toFixed(3) }}°N, {{ item.longitude.toFixed(3) }}°W</span>
                    </div>
                  </td>
                  <td class="px-4 py-3.5">
                    @if (item.quantity <= item.reorderLevel) {
                      <span class="inline-flex items-center gap-1 font-semibold text-[#b06000]">
                        <mat-icon class="!text-[15px] !h-4 !w-4">priority_high</mat-icon>
                        <span>Below Reorder</span>
                      </span>
                    } @else {
                      <span class="font-medium text-[#137333]">Nominal</span>
                    }
                  </td>
                  <td class="px-4 py-3.5 text-right font-mono font-semibold text-[#1f1f1f] tabular-nums">
                    {{ item.quantity }} {{ item.unit }}
                  </td>
                  <td class="px-4 py-3.5 text-right font-mono text-[#5f6368] tabular-nums">
                    {{ item.reorderLevel }} {{ item.unit }}
                  </td>
                  <td class="px-5 py-3.5 text-right">
                    <div class="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        (click)="adjust(item.id, -20)"
                        class="inline-flex items-center gap-0.5 rounded-full border border-[#dadce0] bg-white px-3 py-1.5 font-mono text-xs font-medium text-[#1f1f1f] whitespace-nowrap shrink-0 hover:bg-[#eef3f8]"
                      >
                        <mat-icon class="!text-[14px] !h-3.5 !w-3.5">remove</mat-icon>
                        <span>20</span>
                      </button>
                      <button
                        type="button"
                        (click)="adjust(item.id, 25)"
                        class="inline-flex items-center gap-0.5 rounded-full border border-[#dadce0] bg-white px-3 py-1.5 font-mono text-xs font-medium text-[#1a73e8] whitespace-nowrap shrink-0 hover:bg-[#d3e3fd]/40"
                      >
                        <mat-icon class="!text-[14px] !h-3.5 !w-3.5">add</mat-icon>
                        <span>25</span>
                      </button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- Verified Municipal, Child Protection & GBV Referral Helplines -->
      <section class="rounded-2xl border border-[#dadce0] bg-white">
        <div class="flex flex-wrap items-center justify-between gap-4 border-b border-[#dadce0] px-5 py-4">
          <div>
            <h2 class="text-base font-semibold text-[#1f1f1f]">
              Verified Emergency, Child Protection &amp; GBV Referral Helplines
            </h2>
            <p class="text-xs text-[#444746]">
              Official crisis referral pathways aligned with Civil Protection (SEDEC) and UNICEF shelter safeguarding protocols
            </p>
          </div>

          <div class="flex items-center gap-2.5">
            <a
              [href]="unicefGuideUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 rounded-full border border-[#dadce0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1a73e8] whitespace-nowrap shrink-0 hover:bg-[#eef3f8]"
            >
              <mat-icon class="!text-[15px] !h-4 !w-4">description</mat-icon>
              <span>UNICEF G20 DRR Reference</span>
            </a>

            <button
              type="button"
              (click)="showAddHelpline.set(!showAddHelpline())"
              class="inline-flex items-center gap-1.5 rounded-full border border-[#dadce0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1f1f1f] whitespace-nowrap shrink-0 hover:bg-[#eef3f8]"
            >
              <mat-icon class="!text-[16px] !h-4 !w-4 text-[#1a73e8]">{{ showAddHelpline() ? 'close' : 'add_call' }}</mat-icon>
              <span>{{ showAddHelpline() ? 'Close Form' : 'Add Verified Helpline' }}</span>
            </button>
          </div>
        </div>

        @if (showAddHelpline()) {
          <form
            [formGroup]="helplineForm"
            (ngSubmit)="submitHelpline()"
            class="border-b border-[#dadce0] bg-[#f8fafd] px-5 py-4"
          >
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div class="lg:col-span-2">
                <label for="helplineAgency" class="block text-xs font-medium text-[#1f1f1f]">Agency / Hotline Name</label>
                <input
                  id="helplineAgency"
                  type="text"
                  formControlName="agencyName"
                  placeholder="e.g., Guardianship Council & Family Tracing Desk"
                  class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 text-xs text-[#1f1f1f]"
                />
              </div>
              <div>
                <label for="helplineCategory" class="block text-xs font-medium text-[#1f1f1f]">Category</label>
                <input
                  id="helplineCategory"
                  type="text"
                  formControlName="category"
                  placeholder="Child Protection"
                  class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 text-xs text-[#1f1f1f]"
                />
              </div>
              <div>
                <label for="helplinePhone" class="block text-xs font-medium text-[#1f1f1f]">Phone Number</label>
                <input
                  id="helplinePhone"
                  type="text"
                  formControlName="phoneNumber"
                  placeholder="+1 (800) 555-0192"
                  class="mt-1 w-full rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 font-mono text-xs text-[#1f1f1f]"
                />
              </div>
              <div class="flex items-end">
                <button
                  type="submit"
                  [disabled]="helplineForm.invalid"
                  class="inline-flex w-full items-center justify-center gap-1 rounded-full bg-[#1a73e8] px-4 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 hover:bg-[#1557b0] disabled:opacity-50"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4">verified</mat-icon>
                  <span>Verify &amp; Publish</span>
                </button>
              </div>
            </div>
          </form>
        }

        <div class="divide-y divide-[#eef3f8]">
          @for (line of hub.helplines(); track line.id) {
            <div class="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
              <div>
                <div class="text-sm font-semibold text-[#1f1f1f]">{{ line.agencyName }}</div>
                <div class="mt-0.5 text-xs text-[#5f6368]">
                  <span>{{ line.category }}</span>
                  <span class="mx-1.5" aria-hidden="true">&middot;</span>
                  <span>{{ line.hoursLabel }}</span>
                  <span class="mx-1.5" aria-hidden="true">&middot;</span>
                  <span>{{ line.languages.join(', ') }}</span>
                </div>
              </div>

              <div class="flex items-center gap-3">
                <span class="font-mono text-sm font-semibold text-[#1f1f1f] tabular-nums">
                  {{ line.phoneNumber }}
                </span>
                <button
                  type="button"
                  (click)="copyPhone(line.id, line.phoneNumber)"
                  class="inline-flex items-center gap-1 rounded-full border border-[#dadce0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1f1f1f] whitespace-nowrap shrink-0 hover:bg-[#eef3f8]"
                >
                  <mat-icon class="!text-[15px] !h-4 !w-4 text-[#1a73e8]">
                    {{ copiedId() === line.id ? 'check' : 'content_copy' }}
                  </mat-icon>
                  <span>{{ copiedId() === line.id ? 'Copied' : 'Copy' }}</span>
                </button>
              </div>
            </div>
          }
        </div>
      </section>
    </div>
  `,
})
export class SuppliesHelplinesView {
  readonly hub = inject(ReliefHub);
  private readonly fb = inject(FormBuilder);

  readonly unicefGuideUrl = UNICEF_G20_DRR_GUIDE_URL;
  readonly categoryFilter = signal<'ALL' | SupplyCategory>('ALL');
  readonly showAddHelpline = signal<boolean>(false);
  readonly copiedId = signal<string | null>(null);

  readonly categories: readonly { label: string; value: 'ALL' | SupplyCategory }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'Water', value: 'WATER' },
    { label: 'WASH & Hygiene', value: 'WASH_HYGIENE' },
    { label: 'Food & Infant', value: 'FOOD' },
    { label: 'Child Protection', value: 'CHILD_PROTECTION' },
    { label: 'Medical', value: 'MEDICAL' },
    { label: 'Power', value: 'POWER' },
  ];

  readonly helplineForm = this.fb.nonNullable.group({
    agencyName: ['', [Validators.required, Validators.minLength(3)]],
    category: ['Child Protection & Reunification', [Validators.required]],
    phoneNumber: ['', [Validators.required, Validators.minLength(3)]],
    languages: ['English, Portuguese, Spanish'],
    hoursLabel: ['24/7 Active'],
  });

  readonly filteredSupplies = computed(() => {
    const cat = this.categoryFilter();
    return this.hub.supplies().filter((s) => cat === 'ALL' || s.category === cat);
  });

  async adjust(id: string, delta: number): Promise<void> {
    await this.hub.adjustSupply(id, delta);
  }

  async submitHelpline(): Promise<void> {
    if (this.helplineForm.invalid) return;
    const ok = await this.hub.addHelpline(this.helplineForm.getRawValue());
    if (ok) {
      this.showAddHelpline.set(false);
      this.helplineForm.reset({
        agencyName: '',
        category: 'Child Protection & Reunification',
        phoneNumber: '',
        languages: 'English, Portuguese, Spanish',
        hoursLabel: '24/7 Active',
      });
    }
  }

  copyPhone(id: string, phone: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(phone).catch(() => undefined);
    }
    this.copiedId.set(id);
    window.setTimeout(() => {
      if (this.copiedId() === id) this.copiedId.set(null);
    }, 1800);
  }
}
